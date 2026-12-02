const Transaction = require('../models/Transaction');

const getDashboard = async (req, res) => {
  try {
    const userId = req.user._id;
    const [summaryResult, recentTransactions] = await Promise.all([
      Transaction.aggregate([
        { $match: { user: userId } },
        {
          $group: {
            _id: null,
            transactionCount: { $sum: 1 },
            totalDeposits: {
              $sum: {
                $cond: [
                  { $and: [{ $eq: ['$type', 'deposit'] }, { $eq: ['$status', 'completed'] }] },
                  '$amount',
                  0
                ]
              }
            },
            totalWithdrawals: {
              $sum: {
                $cond: [
                  { $and: [{ $eq: ['$type', 'withdrawal'] }, { $eq: ['$status', 'completed'] }] },
                  '$amount',
                  0
                ]
              }
            }
          }
        },
        { $project: { _id: 0, transactionCount: 1, totalDeposits: 1, totalWithdrawals: 1 } }
      ]),
      Transaction.find({ user: userId }).sort({ createdAt: -1 }).limit(5).lean()
    ]);

    return res.status(200).json({
      balance: req.user.balance,
      profileImage: req.user.profileImage || '',
      verificationStatus: req.user.verificationVideo?.status || 'not_submitted',
      summary: summaryResult[0] || {
        transactionCount: 0,
        totalDeposits: 0,
        totalWithdrawals: 0
      },
      recentTransactions
    });
  } catch (error) {
    console.error('Could not load dashboard:', error);
    return res.status(500).json({ message: 'Could not load dashboard' });
  }
};

const getTransactions = async (req, res) => {
  try {
    const transactions = await Transaction.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      count: transactions.length,
      transactions
    });
  } catch (error) {
    console.error('Could not load transactions:', error);
    return res.status(500).json({ message: 'Could not load transactions' });
  }
};

module.exports = { getDashboard, getTransactions };
