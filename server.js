const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const mongoose = require('mongoose');
const logger = require('./config/logger');

const PORT = Number(process.env.PORT) || 5000;
let server;
let shuttingDown = false;

const startServer = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    server = app.listen(PORT, () => {
      logger.info({ port: PORT }, 'Server is running');
    });
  } catch (error) {
    logger.fatal({ err: error }, 'Server startup failed');
    process.exit(1);
  }
};

const shutdown = (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info({ signal }, 'Starting graceful shutdown');
  const forceShutdown = setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
  forceShutdown.unref();

  const closeHttpServer = server
    ? new Promise((resolve) => server.close(resolve))
    : Promise.resolve();

  closeHttpServer
    .then(() => mongoose.disconnect())
    .then(() => {
      clearTimeout(forceShutdown);
      logger.info('Graceful shutdown complete');
      process.exit(0);
    })
    .catch((error) => {
      clearTimeout(forceShutdown);
      logger.error({ err: error }, 'Error during graceful shutdown');
      process.exit(1);
    });
};

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

startServer();
