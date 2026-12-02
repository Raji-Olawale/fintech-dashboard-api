const Transaction = require('../models/Transaction');
const { getDashboard } = require('../controllers/dashboardController');

const createResponse = () => {
  const response = {};
  response.status = jest.fn((status) => {
    response.statusCode = status;
    return response;
  });
  response.json = jest.fn((body) => {
    response.body = body;
    return response;
  });
  return response;
};

describe('dashboard response', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('includes verification status without changing dashboard fields', async () => {
    const query = {
      sort: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([])
    };
    jest.spyOn(Transaction, 'aggregate').mockResolvedValue([]);
    jest.spyOn(Transaction, 'find').mockReturnValue(query);
    const response = createResponse();

    await getDashboard(
      {
        user: {
          _id: '507f1f77bcf86cd799439011',
          balance: 42000,
          profileImage: 'https://images.example/profile',
          verificationVideo: { status: 'approved' }
        }
      },
      response
    );

    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual({
      balance: 42000,
      profileImage: 'https://images.example/profile',
      verificationStatus: 'approved',
      summary: {
        transactionCount: 0,
        totalDeposits: 0,
        totalWithdrawals: 0
      },
      recentTransactions: []
    });
    expect(response.body).not.toHaveProperty('verificationVideo.publicId');
  });
});
