const mongoose = require('mongoose');
const logger = require('./logger');

mongoose.connection.on('error', (error) => {
  logger.error({ err: error }, 'MongoDB connection error');
});

mongoose.connection.on('disconnected', () => {
  logger.warn('MongoDB disconnected');
});

const connectDB = async () => {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI must be configured');
  }
  try {
    const conn = await mongoose.connect(mongoUri);
    logger.info({ host: conn.connection.host, database: conn.connection.name }, 'MongoDB connected');
  } catch (error) {
    logger.fatal({ err: error }, 'MongoDB connection failed');
    throw new Error(
      `MongoDB connection failed; check DNS/SRV access and MONGODB_URI: ${error.message}`,
      { cause: error }
    );
  }
};

module.exports = connectDB;
