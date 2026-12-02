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

describe('dashboard API', () => {
  let user;
  let token;

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Transaction.deleteMany({})]);
    user = await User.create({
      username: 'dashboarduser',
      email: 'dashboard@example.com',
      password: 'password123'
    });
    token = createToken(user);
  });

  it('returns dashboard summary for an authenticated user', async () => {
    await Transaction.create({
      user: user._id,
      type: 'deposit',
      amount: 250,
      status: 'completed'
    });

    const response = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.summary).toEqual({
      transactionCount: 1,
      totalDeposits: 250,
      totalWithdrawals: 0
    });
    expect(response.body.verificationStatus).toBe('not_submitted');
    expect(response.body.recentTransactions).toHaveLength(1);
  });

  it('rejects requests without an authentication token', async () => {
    const response = await request(app).get('/api/dashboard');

    expect(response.status).toBe(401);
  });
});
