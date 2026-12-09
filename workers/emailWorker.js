require('dotenv').config();

const { Worker } = require('bullmq');
const { createRedisConnection } = require('../config/redis');
const { EMAIL_QUEUE_NAME } = require('../queues/emailQueue');
const { sendNotificationEmail } = require('../utils/email');
const logger = require('../config/logger');

const concurrency = 5;
const redisConnection = createRedisConnection();
const worker = new Worker(
  EMAIL_QUEUE_NAME,
  async (job) => {
    if (job.name !== 'send-notification-email') {
      throw new Error(`Unsupported email job type: ${job.name}`);
    }

    const { recipient, subject, content } = job.data || {};
    await sendNotificationEmail(recipient, subject, content);
    return { recipient };
  },
  { connection: redisConnection, concurrency }
);

worker.on('ready', () => {
  logger.info({ queue: EMAIL_QUEUE_NAME, concurrency }, 'Email worker connected and waiting for jobs');
});

worker.on('completed', (job) => {
  logger.info({ jobId: job.id, jobName: job.name }, 'Email job completed');
});

worker.on('failed', (job, error) => {
  logger.error({ err: error, jobId: job?.id, jobName: job?.name }, 'Email job failed');
});

worker.on('error', (error) => {
  logger.error({ err: error }, 'Email worker error');
});

let shuttingDown = false;
const shutdown = async (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Stopping email worker');

  try {
    await worker.close();
    if (redisConnection.status !== 'end') {
      await redisConnection.quit();
    }
    logger.info('Email worker shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'Email worker shutdown failed');
    process.exit(1);
  }
};

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));