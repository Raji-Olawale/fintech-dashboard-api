const express = require('express');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', protect, (req, res) => {
  return res.status(200).json({
    message: 'You have accessed a protected route',
    user: {
      id: req.user._id,
      username: req.user.username,
      email: req.user.email,
      role: req.user.role
    }
  });
});

router.get('/admin', protect, authorizeRoles('admin'), (req, res) => {
  return res.status(200).json({ message: 'Admin access granted' });
});

module.exports = router;
