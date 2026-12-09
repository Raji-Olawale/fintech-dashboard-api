process.env.PAYSTACK_SECRET_KEY = 'test-payments-secret';

jest.mock('../config/paystack', () => ({
  post: jest.fn(),
  get: jest.fn()
}));
jest.mock('../queues/addEmailJob', () => ({ addEmailJob: jest.fn() }));

const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../app');
const paystack = require('../config/paystack');
const { addEmailJob } = require('../queues/addEmailJob');
const Transaction = require('../models/Transaction');
const User = require('../models/User');

const createToken = (user) =>
  jwt.sign(
    { userId: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

describe('payment API', () => {
  let user;
  let token;

  beforeEach(async () => {
    jest.clearAllMocks();
    addEmailJob.mockResolvedValue({ id: 'queued-email' });
    await Promise.all([User.deleteMany({}), Transaction.deleteMany({})]);
    user = await User.create({
      username: 'paymentuser',
      email: 'payments@example.com',
      password: 'password123',
      balance: 1000
    });
    token = createToken(user);
  });

  it('initializes a Paystack checkout using the authenticated email and amount in kobo', async () => {
    paystack.post.mockImplementation(async (path, body) => ({
      data: {
        status: true,
        data: {
          authorization_url: 'https://checkout.paystack.com/test',
          reference: body.reference
        }
      }
    }));

    const response = await request(app)
      .post('/api/payments/initialize')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 25.5 });

    expect(response.status).toBe(201);
    expect(response.body.authorizationUrl).toBe('https://checkout.paystack.com/test');
    expect(response.body.reference).toMatch(/^ns_/);
    expect(paystack.post).toHaveBeenCalledWith('/transaction/initialize', expect.objectContaining({
      email: user.email,
      amount: 2550,
      reference: response.body.reference,
      currency: 'NGN'
    }));
    const payment = await Transaction.findOne({ reference: response.body.reference });
    expect(payment).toMatchObject({
      user: user._id,
      type: 'deposit',
      amount: 25.5,
      status: 'pending',
      provider: 'paystack'
    });
  });

  it('rejects invalid amounts before contacting Paystack', async () => {
    const response = await request(app)
      .post('/api/payments/initialize')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 10.001 });

    expect(response.status).toBe(400);
    expect(paystack.post).not.toHaveBeenCalled();
    expect(await Transaction.countDocuments()).toBe(0);
  });

  it('verifies a matching successful payment and credits the wallet once', async () => {
    const payment = await Transaction.create({
      user: user._id,
      type: 'deposit',
      amount: 250,
      status: 'pending',
      reference: 'ns_verified_payment',
      currency: 'NGN',
      provider: 'paystack'
    });
    paystack.get.mockResolvedValue({
      data: {
        status: true,
        data: {
          reference: payment.reference,
          amount: 25000,
          currency: 'NGN',
          status: 'success'
        }
      }
    });

    const verify = () => request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ reference: payment.reference });
    const firstResponse = await verify();
    const secondResponse = await verify();

    expect(firstResponse.status).toBe(200);
    expect(firstResponse.body.balance).toBe(1250);
    expect(secondResponse.status).toBe(200);
    expect((await User.findById(user._id)).balance).toBe(1250);
    expect((await Transaction.findById(payment._id)).status).toBe('completed');
    expect(paystack.get).toHaveBeenCalledTimes(1);
    expect(addEmailJob).toHaveBeenCalledWith(
      user.email,
      'Deposit confirmed',
      expect.stringContaining(payment.reference),
      { jobId: `payment-confirmation-${payment._id.toString()}` }
    );
  });

  it('keeps a completed payment successful when the email queue is unavailable', async () => {
    const payment = await Transaction.create({
      user: user._id,
      type: 'deposit',
      amount: 25,
      status: 'pending',
      reference: 'ns_queue_failure',
      currency: 'NGN',
      provider: 'paystack'
    });
    paystack.get.mockResolvedValue({
      data: {
        status: true,
        data: {
          reference: payment.reference,
          amount: 2500,
          currency: 'NGN',
          status: 'success'
        }
      }
    });
    addEmailJob.mockRejectedValue(new Error('Redis unavailable'));

    const response = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ reference: payment.reference });

    expect(response.status).toBe(200);
    expect((await User.findById(user._id)).balance).toBe(1025);
    expect((await Transaction.findById(payment._id)).status).toBe('completed');
  });

  it('credits the wallet only once when the same payment is verified concurrently', async () => {
    const payment = await Transaction.create({
      user: user._id,
      type: 'deposit',
      amount: 250,
      status: 'pending',
      reference: 'ns_concurrent_payment',
      currency: 'NGN',
      provider: 'paystack'
    });

    let verificationRequests = 0;
    let releaseVerifications;
    const verificationsReady = new Promise((resolve) => {
      releaseVerifications = resolve;
    });
    paystack.get.mockImplementation(async () => {
      verificationRequests += 1;
      if (verificationRequests === 2) releaseVerifications();
      await verificationsReady;
      return {
        data: {
          status: true,
          data: {
            reference: payment.reference,
            amount: 25000,
            currency: 'NGN',
            status: 'success'
          }
        }
      };
    });

    const verify = () => request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ reference: payment.reference });
    const responses = await Promise.all([verify(), verify()]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(responses.map((response) => response.body.balance)).toEqual([1250, 1250]);
    expect((await User.findById(user._id)).balance).toBe(1250);
    expect((await Transaction.findById(payment._id)).status).toBe('completed');
    expect(paystack.get).toHaveBeenCalledTimes(2);
  });

  it('does not credit a payment when the provider amount does not match', async () => {
    const payment = await Transaction.create({
      user: user._id,
      type: 'deposit',
      amount: 250,
      status: 'pending',
      reference: 'ns_wrong_amount',
      currency: 'NGN',
      provider: 'paystack'
    });
    paystack.get.mockResolvedValue({
      data: {
        status: true,
        data: {
          reference: payment.reference,
          amount: 100,
          currency: 'NGN',
          status: 'success'
        }
      }
    });

    const response = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ reference: payment.reference });

    expect(response.status).toBe(409);
    expect((await User.findById(user._id)).balance).toBe(1000);
    expect((await Transaction.findById(payment._id)).status).toBe('pending');
  });

  it('does not reveal provider details when Paystack rate-limits a request', async () => {
    paystack.post.mockRejectedValue({
      isAxiosError: true,
      response: { status: 429, data: { message: 'private provider detail' } }
    });

    const response = await request(app)
      .post('/api/payments/initialize')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 20 });

    expect(response.status).toBe(503);
    expect(response.body.message).not.toContain('private provider detail');
  });
});
