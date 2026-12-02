jest.mock('../middleware/authMiddleware', () => ({
  protect: (req, res, next) => {
    if (req.headers.authorization !== 'Bearer test-token') {
      return res.status(401).json({ message: 'Authentication required' });
    }

    req.user = { _id: '507f1f77bcf86cd799439011' };
    return next();
  },
  authorizeRoles: () => (req, res, next) => next()
}));

const request = require('supertest');
const app = require('../app');

describe('verification video upload route', () => {
  it('rejects requests without a video', async () => {
    const response = await request(app)
      .post('/api/videos/verification-video')
      .set('Authorization', 'Bearer test-token');

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/No video uploaded/);
  });

  it('rejects unsupported multipart MIME types', async () => {
    const response = await request(app)
      .post('/api/videos/verification-video')
      .set('Authorization', 'Bearer test-token')
      .attach('video', Buffer.from('not a video'), {
        filename: 'document.pdf',
        contentType: 'application/pdf'
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Only MP4, WebM and MOV videos are allowed');
  });

  it('rejects a non-video file renamed and submitted as MP4', async () => {
    const response = await request(app)
      .post('/api/videos/verification-video')
      .set('Authorization', 'Bearer test-token')
      .attach('video', Buffer.from('not a video'), {
        filename: 'document.mp4',
        contentType: 'video/mp4'
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Video content does not match the submitted file type.');
  });
});
