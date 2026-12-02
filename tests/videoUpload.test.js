const express = require('express');
const request = require('supertest');
const videoUpload = require('../middleware/videoUpload');

const app = express();
app.post('/video', videoUpload, (req, res) => {
  res.status(200).json({ size: req.file.size });
});

describe('video upload middleware', () => {
  it('rejects files larger than 25 MB', async () => {
    const response = await request(app)
      .post('/video')
      .attach('video', Buffer.alloc(25 * 1024 * 1024 + 1), {
        filename: 'large.mp4',
        contentType: 'video/mp4'
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('File is too large. Maximum size is 25 MB.');
  });

  it('rejects extra multipart fields', async () => {
    const response = await request(app)
      .post('/video')
      .field('description', 'not allowed')
      .attach('video', Buffer.from('video'), {
        filename: 'short.mp4',
        contentType: 'video/mp4'
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/field/i);
  });
});
