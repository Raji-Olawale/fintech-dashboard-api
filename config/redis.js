const IORedis = require('ioredis');

const createRedisConnection = () => {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    throw new Error('REDIS_URL must be configured');
  }

  return new IORedis(redisUrl, { maxRetriesPerRequest: null });
};

module.exports = { createRedisConnection };