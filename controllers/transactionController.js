const crypto = require('crypto');
const Transaction = require('../models/Transaction');
const User = require('../models/User');

const makeTransaction = async (req, res) => {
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
        console.error('Failed to reverse balance after transaction creation failed:', rollbackError);
        return res.status(500).json({
          message: 'Deposit failed and balance reversal needs review. Contact support.'
        });
      }
    }

    console.error('Could not complete deposit:', error);
    return res.status(500).json({ message: 'Could not complete deposit' });
  }
};

module.exports = { makeTransaction };
