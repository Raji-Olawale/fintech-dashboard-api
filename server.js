const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const mongoose = require('mongoose');

const PORT = Number(process.env.PORT) || 5000;
let server;
let shuttingDown = false;

const startServer = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    server = app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Server startup failed:', error);
    process.exit(1);
  }
};

const shutdown = (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`${signal} received. Starting graceful shutdown...`);
  const forceShutdown = setTimeout(() => {
    console.error('Forced shutdown after timeout');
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
      console.log('Graceful shutdown complete');
      process.exit(0);
    })
    .catch((error) => {
      clearTimeout(forceShutdown);
      console.error('Error during graceful shutdown:', error);
      process.exit(1);
    });
};

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

startServer();
