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

describe('upload API', () => {
  let user;
  let token;

  beforeEach(async () => {
    await User.deleteMany({});
    user = await User.create({
      username: 'uploaduser',
      email: 'upload@example.com',
      password: 'password123'
    });
    token = createToken(user);
  });

  it('receives a PNG in memory without returning its buffer', async () => {
    const image = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=',
      'base64'
    );
    const response = await request(app)
      .post('/api/uploads/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', image, 'me.png');

    expect(response.status).toBe(200);
    expect(response.body.file.originalName).toBe('me.png');
    expect(response.body.file).toEqual({
      originalName: 'me.png',
      mimeType: 'image/png',
      sizeInBytes: image.length
    });
    expect(response.body).not.toHaveProperty('buffer');
    expect(response.body.file).not.toHaveProperty('buffer');
  });

  it('rejects files that are not supported image types', async () => {
    const response = await request(app)
      .post('/api/uploads/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', Buffer.from('not an image'), {
        filename: 'notes.txt',
        contentType: 'text/plain'
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Only JPEG, PNG and WebP images are allowed');
  });

  it('rejects files larger than 2 MB', async () => {
    const response = await request(app)
      .post('/api/uploads/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', Buffer.alloc(2 * 1024 * 1024 + 1), 'large.png');

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('File is too large. Maximum size is 2 MB.');
  });

  it('rejects requests without a file', async () => {
    const response = await request(app)
      .post('/api/uploads/avatar')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      'No file uploaded. Send an image in the "avatar" field.'
    );
  });

  it('rejects requests without authentication', async () => {
    const response = await request(app)
      .post('/api/uploads/avatar')
      .attach('avatar', Buffer.from('image'), 'me.png');

    expect(response.status).toBe(401);
  });

  it('rejects uploads using a different field name', async () => {
    const response = await request(app)
      .post('/api/uploads/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('photo', Buffer.from('image'), 'me.png');

    expect(response.status).toBe(400);
  });
});
