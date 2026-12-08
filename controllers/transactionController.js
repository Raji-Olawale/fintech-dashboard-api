const crypto = require('crypto');
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const logger = require('../config/logger');
const { trackEvent } = require('../services/analyticsService');

const makeTransaction = async (req, res, next) => {
  const { type, amount, description } = req.body;
  if (
    !['deposit', 'withdrawal'].includes(type) ||
    typeof amount !== 'number' ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    (description !== undefined &&
      (typeof description !== 'string' || description.length > 500))
  ) {
    return res.status(400).json({
      message: 'A deposit or withdrawal type, positive amount, and optional description of at most 500 characters are required'
    });
  }
  if (type === 'deposit') {
    return res.status(400).json({
      message: 'Deposits must be initialized through the payment service'
    });
  }

  let updatedUser;
  try {
    if (type === 'withdrawal') {
      updatedUser = await User.findOneAndUpdate(
        { _id: req.user._id, balance: { $gte: amount } },
        { $inc: { balance: -amount } },
        { new: true, runValidators: true }
      );
    } else {
      updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        { $inc: { balance: amount } },
        { new: true, runValidators: true }
      );
    }

    if (!updatedUser) {
      if (type === 'withdrawal') {
        return res.status(400).json({ message: 'Insufficient balance for this withdrawal' });
      }
      return res.status(404).json({ message: 'User not found' });
    }

    const [transaction] = await Transaction.create([{
      user: updatedUser._id,
      type,
      amount,
      description,
      status: 'completed',
      reference: crypto.randomUUID()
    }]);
    logger.info({ userId: updatedUser._id.toString(), transactionId: transaction._id.toString(), requestId: req.id }, 'Transaction created');
    await trackEvent('transaction_creation', updatedUser._id, req.id);

    return res.status(201).json({
      message: `${type === 'deposit' ? 'Deposit' : 'Withdrawal'} completed successfully`,
      balance: updatedUser.balance,
      transaction
    });
  } catch (error) {
    if (updatedUser) {
      try {
        const rollback = await User.findByIdAndUpdate(
          updatedUser._id,
          { $inc: { balance: type === 'deposit' ? -amount : amount } },
          { runValidators: true }
        );
        if (!rollback) {
          throw new Error('User was not found during balance rollback');
        }
      } catch (rollbackError) {
        logger.error({ err: rollbackError, userId: updatedUser._id.toString(), requestId: req.id }, 'Failed to reverse balance after transaction creation failed');
        return next(rollbackError);
      }
    }

    logger.error({ err: error, userId: req.user?._id?.toString(), requestId: req.id }, 'Could not complete transaction');
    return next(error);
  }
};

module.exports = { makeTransaction };
