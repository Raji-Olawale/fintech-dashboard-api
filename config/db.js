const mongoose = require('mongoose');

mongoose.connection.on('error', (error) => {
  console.error('MongoDB connection error:', error);
});

mongoose.connection.on('disconnected', () => {
  console.error('MongoDB disconnected');
});

const connectDB = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI must be configured');
  }
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    throw new Error(
      `MongoDB connection failed; check DNS/SRV access and MONGO_URI: ${error.message}`,
      { cause: error }
    );
  }
};

module.exports = connectDB;
