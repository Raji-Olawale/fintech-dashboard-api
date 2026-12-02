const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../app');
const Transaction = require('../models/Transaction');
const User = require('../models/User');

const createToken = (user) =>
  jwt.sign(
    { userId: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

describe('transaction API', () => {
  let user;
  let token;

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Transaction.deleteMany({})]);
    user = await User.create({
      username: 'transactionuser',
      email: 'transactions@example.com',
      password: 'password123',
      balance: 1000
    });
    token = createToken(user);
  });

  it('does not allow deposits to bypass Paystack checkout', async () => {
    const response = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'deposit', amount: 200 });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/payment service/);
    expect((await User.findById(user._id)).balance).toBe(1000);
    expect(await Transaction.countDocuments({ user: user._id })).toBe(0);
  });

  it('debits the account for a successful withdrawal', async () => {
    const response = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'withdrawal', amount: 300 });

    expect(response.status).toBe(201);
    expect(response.body.balance).toBe(700);
    expect(response.body.transaction.type).toBe('withdrawal');
  });

  it('rejects invalid transaction amounts without changing the balance', async () => {
    const response = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'deposit', amount: -50 });

    expect(response.status).toBe(400);
    const persistedUser = await User.findById(user._id);
    expect(persistedUser.balance).toBe(1000);
    expect(await Transaction.countDocuments({ user: user._id })).toBe(0);
  });

  it('rejects withdrawals exceeding the available balance', async () => {
    const response = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'withdrawal', amount: 1001 });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Insufficient balance for this withdrawal');
  });
});
