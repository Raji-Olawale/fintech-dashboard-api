require('dotenv').config();
const Sentry = require('@sentry/node');
const logger = require('./config/logger');
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE) || 0
  });
} else {
  logger.warn('SENTRY_DSN is not configured; error reporting is disabled');
}
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const xss = require('xss-clean');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const protectedRoutes = require('./routes/protectedRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const profileRoutes = require('./routes/profileRoutes');
const videoRoutes = require('./routes/videoRoutes');
const errorHandler = require('./middleware/errorHandler');
const requestLogger = require('./middleware/requestLogger');
const performanceMonitor = require('./middleware/performanceMonitor');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');

const app = express();
app.use(requestLogger);
app.use(performanceMonitor);
const clientUrls = (process.env.CLIENT_URLS || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const allowedOrigins = new Set([
  ...clientUrls,
  'http://localhost:5173',
  'http://localhost:3000'
]);

const mountApiRoutes = () => {
  app.use('/api/auth', authRoutes);
  app.use('/api/protected', protectedRoutes);
  app.use('/api', dashboardRoutes);
  app.use('/api/transactions', transactionRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/uploads', uploadRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/videos', videoRoutes);
};

// const mountFrontendRoutes = () => {
//   const pages = {
//     '/': 'index.html',
//     '/login': 'login.html',
//     '/signup': 'signup.html',
//     '/dashboard': 'dashboard.html',
//     '/transactions': 'transactions.html',
//     '/html/login.html': 'login.html',
//     '/html/signup.html': 'signup.html',
//     '/html/dashboard.html': 'dashboard.html',
//     '/html/transactions.html': 'transactions.html'
//   };

//   Object.entries(pages).forEach(([route, file]) => {
//     app.get(route, (req, res) => {
//       res.sendFile(path.join(__dirname, 'public', 'html', file));
//     });
//   });
// };

// Security HTTP headers
app.use(helmet());

// Enable Cross-Origin Resource Sharing (CORS) for trusted frontends.
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin.replace(/\/+$/, ''))) {
      return callback(null, true);
    }
    const corsError = new Error('Origin is not allowed by CORS');
    corsError.statusCode = 403;
    return callback(corsError);
  },
  allowedHeaders: ['Authorization', 'Content-Type'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  credentials: true
}));

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Swagger API documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Rate limiting to prevent brute-force / DoS attacks
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per 15 minutes
  standardHeaders: true, // Return standard rate limit headers
  legacyHeaders: false, // Disable X-RateLimit-* headers
  message: {
    status: 429,
    message: 'Too many requests from this IP, please try again after 15 minutes.'
  }
});
app.use(limiter);

// Body parser with size limits
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Data sanitization against XSS attacks
app.use(xss());

// Serve the frontend assets from the public directory.
app.use(express.static(path.join(__dirname, 'public')));

mountApiRoutes();

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'API is running with security best practices enabled'
  });
});

// Frontend entry points
// mountFrontendRoutes();

app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: `Cannot ${req.method} ${req.originalUrl}`
  });
});

app.use(errorHandler);

module.exports = app;
