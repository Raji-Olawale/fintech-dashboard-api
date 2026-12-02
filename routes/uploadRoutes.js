const express = require('express');
const { uploadAvatar: handleAvatarUpload } = require('../controllers/uploadController');
const { protect } = require('../middleware/authMiddleware');
const { uploadAvatar } = require('../middleware/upload');

const router = express.Router();

router.post('/avatar', protect, uploadAvatar, handleAvatarUpload);

module.exports = router;
