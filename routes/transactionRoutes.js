const express = require('express');
const { makeTransaction } = require('../controllers/transactionController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/', protect, makeTransaction);

module.exports = router;
