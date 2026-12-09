const { Queue } = require('bullmq');
const { createRedisConnection } = require('../config/redis');

const EMAIL_QUEUE_NAME = 'email-notifications';
let emailQueue;

const getEmailQueue = () => {
  if (!emailQueue) {
    emailQueue = new Queue(EMAIL_QUEUE_NAME, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: { age: 86400, count: 1000 },
        removeOnFail: { age: 604800, count: 5000 }
      }
    });
  }
  return emailQueue;
};

module.exports = { EMAIL_QUEUE_NAME, getEmailQueue };