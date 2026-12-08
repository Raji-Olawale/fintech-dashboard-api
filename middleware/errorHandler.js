const Sentry = require('@sentry/node');
const logger = require('../config/logger');

const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode = Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
    ? error.statusCode
    : 500;

  if (statusCode >= 500) {
    logger.error({ err: error, requestId: req.id, method: req.method, path: req.path }, 'Unhandled application error');
    Sentry.captureException(error, {
      user: req.user?._id ? { id: req.user._id.toString() } : undefined,
      tags: { requestId: req.id }
    });
  } else {
    logger.warn({ err: error, requestId: req.id, statusCode }, 'Request failed');
  }

  return res.status(statusCode).json({
    message: statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : (error.message || 'Internal server error')
  });
};

module.exports = errorHandler;
