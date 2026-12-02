const express = require('express');
const rateLimit = require('express-rate-limit');
const { uploadVerificationVideo } = require('../controllers/videoController');
const { protect } = require('../middleware/authMiddleware');
const videoUpload = require('../middleware/videoUpload');

const router = express.Router();
const verificationUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 429,
    message: 'Too many verification video submissions. Please try again after 15 minutes.'
  }
});

router.post(
  '/verification-video',
  protect,
  verificationUploadLimiter,
  videoUpload,
  uploadVerificationVideo
);

module.exports = router;
