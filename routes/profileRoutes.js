const express = require('express');
const { uploadProfileImage } = require('../controllers/profileController');
const { protect } = require('../middleware/authMiddleware');
const { uploadProfile } = require('../middleware/upload');

const router = express.Router();

router.post('/upload-profile', protect, uploadProfile, uploadProfileImage);

module.exports = router;
