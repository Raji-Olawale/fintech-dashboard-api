const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');

const createToken = (user) =>
  jwt.sign(
    { userId: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

describe('authentication API', () => {
  let user;

  beforeEach(async () => {
    await User.deleteMany({});
    user = await User.create({
      username: 'testuser',
      email: 'testuser@example.com',
      password: 'password123'
    });
  });

  it('logs in with valid credentials and returns a usable token', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'password123' });

    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe(user.email);
    expect(response.body.token).toEqual(expect.any(String));

    const token = createToken(user);
    const protectedResponse = await request(app)
      .get('/api/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(protectedResponse.status).toBe(200);
    expect(protectedResponse.body.user.id).toBe(user._id.toString());
  });

  it('rejects invalid credentials', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'wrong-password' });

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Invalid email or password');
  });
});
