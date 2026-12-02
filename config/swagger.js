const swaggerJsdoc = require('swagger-jsdoc');

const PORT = process.env.PORT || 5000;
const APP_URL = process.env.APP_URL || `http://localhost:${PORT}`;

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Fintech Dashboard API',
      version: '1.1.0',
      description:
        'Backend services for user authentication, account dashboard data, protected resources, and deposit/withdrawal transactions.'
    },
    servers: [
      { url: APP_URL, description: 'Configured application server' },
      { url: `http://localhost:${PORT}`, description: 'Local development server' }
    ],
    tags: [
      { name: 'Authentication', description: 'User registration and login' },
      { name: 'Protected', description: 'Authenticated and role-protected resources' },
      { name: 'Dashboard', description: 'Dashboard summaries and transaction history' },
      { name: 'Transactions', description: 'Create deposits and withdrawals' },
      { name: 'Videos', description: 'Private identity verification video submissions' }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      },
      schemas: {
        RegisterInput: {
          type: 'object',
          required: ['username', 'email', 'password'],
          properties: {
            username: { type: 'string', minLength: 1, example: 'johndoe' },
            email: { type: 'string', format: 'email', example: 'john@example.com' },
            password: { type: 'string', format: 'password', minLength: 8, example: 'strongPassword123' }
          }
        },
        LoginInput: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: { type: 'string', format: 'email', example: 'john@example.com' },
            password: { type: 'string', format: 'password', example: 'strongPassword123' }
          }
        },
        User: {
          type: 'object',
          properties: {
            id: { type: 'string', example: '66e2fd4caa5d123456789abc' },
            username: { type: 'string', example: 'johndoe' },
            email: { type: 'string', format: 'email', example: 'john@example.com' },
            role: { type: 'string', example: 'user' },
            balance: { type: 'number', minimum: 0, example: 40000 },
            isEmailVerified: { type: 'boolean', example: false }
          }
        },
        AuthResponse: {
          type: 'object',
          properties: {
            message: { type: 'string', example: 'Registration successful. Verify your email with the code we sent.' },
            token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
            user: { $ref: '#/components/schemas/User' }
          }
        },
        TransactionInput: {
          type: 'object',
          required: ['type', 'amount'],
          properties: {
            type: {
              type: 'string',
              enum: ['deposit', 'withdrawal'],
              example: 'deposit'
            },
            amount: {
              type: 'number',
              minimum: 0,
              exclusiveMinimum: true,
              example: 5000
            },
            description: {
              type: 'string',
              maxLength: 500,
              example: 'Salary payment'
            }
          }
        },
        Transaction: {
          type: 'object',
          properties: {
            _id: { type: 'string', example: '66e2fd4caa5d123456789def' },
            user: { type: 'string', example: '66e2fd4caa5d123456789abc' },
            type: { type: 'string', enum: ['deposit', 'withdrawal', 'transfer'], example: 'deposit' },
            amount: { type: 'number', minimum: 0.01, example: 5000 },
            description: { type: 'string', example: 'Salary payment' },
            status: { type: 'string', enum: ['pending', 'completed', 'failed'], example: 'completed' },
            reference: { type: 'string', format: 'uuid', example: '3ea2f0a4-cd44-4a6d-bb74-7eafcf7ef84e' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' }
          }
        },
        DashboardSummary: {
          type: 'object',
          properties: {
            transactionCount: { type: 'integer', minimum: 0, example: 3 },
            totalDeposits: { type: 'number', minimum: 0, example: 15000 },
            totalWithdrawals: { type: 'number', minimum: 0, example: 2500 }
          }
        },
        ErrorResponse: {
          type: 'object',
          required: ['message'],
          properties: {
            message: { type: 'string', example: 'Invalid or expired token' }
          }
        }
      }
    },
    security: [
      { bearerAuth: [] }
    ],
    paths: {
      '/': {
        get: {
          tags: ['Protected'],
          summary: 'Check API status',
          security: [],
          responses: {
            200: {
              description: 'API is running',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string', example: 'success' },
                      message: { type: 'string', example: 'API is running with security best practices enabled' }
                    }
                  }
                }
              }
            }
          }
        }
      },
      '/api/auth/register': {
        post: {
          tags: ['Authentication'],
          summary: 'Register a user',
          security: [],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/RegisterInput' }
              }
            }
          },
          responses: {
            201: {
              description: 'User registered',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/AuthResponse' }
                }
              }
            },
            400: { description: 'Invalid registration data', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            409: { description: 'Username or email already registered', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
          }
        }
      },
      '/api/auth/login': {
        post: {
          tags: ['Authentication'],
          summary: 'Log in a user',
          security: [],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/LoginInput' }
              }
            }
          },
          responses: {
            200: {
              description: 'Login successful',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/AuthResponse' }
                }
              }
            },
            400: { description: 'Email and password are required', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            401: { description: 'Invalid email or password', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            500: { description: 'Login failed', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
          }
        }
      },
      '/api/protected': {
        get: {
          tags: ['Protected'],
          summary: 'Get the authenticated user',
          responses: {
            200: { description: 'Protected resource accessed' },
            401: { description: 'Missing or invalid bearer token', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
          }
        }
      },
      '/api/protected/admin': {
        get: {
          tags: ['Protected'],
          summary: 'Get an admin-only resource',
          responses: {
            200: { description: 'Admin access granted' },
            401: { description: 'Missing or invalid bearer token', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            403: { description: 'The authenticated user is not an admin', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
          }
        }
      },
      '/api/dashboard': {
        get: {
          tags: ['Dashboard'],
          summary: 'Get dashboard summary and recent transactions',
          responses: {
            200: {
              description: 'Dashboard data',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      balance: { type: 'number', example: 40000 },
                      profileImage: { type: 'string', example: 'https://res.cloudinary.com/example/image/upload/profile.jpg' },
                      verificationStatus: {
                        type: 'string',
                        enum: ['not_submitted', 'pending_review', 'approved', 'rejected'],
                        example: 'not_submitted'
                      },
                      summary: { $ref: '#/components/schemas/DashboardSummary' },
                      recentTransactions: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/Transaction' }
                      }
                    }
                  }
                }
              }
            },
            401: { description: 'Missing or invalid bearer token', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            500: { description: 'Could not load dashboard', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
          }
        }
      },
      '/api/videos/verification-video': {
        post: {
          tags: ['Videos'],
          summary: 'Submit a private identity verification video',
          description:
            'Accepts one MP4, WebM, or MOV file up to 25 MB and 60 seconds. A new video can be submitted only when the current status is not_submitted or rejected. The private video location is never returned.',
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  required: ['video'],
                  properties: {
                    video: { type: 'string', format: 'binary' }
                  }
                }
              }
            }
          },
          responses: {
            201: {
              description: 'Video submitted for review',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      message: { type: 'string', example: 'Verification video submitted successfully' },
                      verificationStatus: { type: 'string', enum: ['pending_review'] }
                    }
                  }
                }
              }
            },
            400: { description: 'Missing, unsupported, invalid, oversized, or too-long video', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            401: { description: 'Missing or invalid bearer token', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            409: { description: 'The current verification status does not allow a new submission', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            429: { description: 'Too many verification video submissions', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            500: { description: 'Could not save verification video', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
          }
        }
      },
      '/api/transactions': {
        get: {
          tags: ['Dashboard'],
          summary: 'Get all transactions for the authenticated user',
          responses: {
            200: {
              description: 'Transaction history',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      count: { type: 'integer', minimum: 0, example: 3 },
                      transactions: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/Transaction' }
                      }
                    }
                  }
                }
              }
            },
            401: { description: 'Missing or invalid bearer token', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            500: { description: 'Could not load transactions', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
          }
        },
        post: {
          tags: ['Transactions'],
          summary: 'Create a deposit or withdrawal',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/TransactionInput' }
              }
            }
          },
          responses: {
            201: {
              description: 'Transaction completed',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      message: { type: 'string', example: 'Deposit completed successfully' },
                      balance: { type: 'number', example: 45000 },
                      transaction: { $ref: '#/components/schemas/Transaction' }
                    }
                  }
                }
              }
            },
            400: { description: 'Invalid input or insufficient balance', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            401: { description: 'Missing or invalid bearer token', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            404: { description: 'User not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            500: { description: 'Transaction could not be completed', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
          }
        }
      }
    }
  },
  apis: ['./routes/*.js']
};

module.exports = swaggerJsdoc(options);