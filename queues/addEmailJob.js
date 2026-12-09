const { getEmailQueue } = require('./emailQueue');

const addEmailJob = async (recipient, subject, content, options = {}) => {
  if (
    typeof recipient !== 'string' || !recipient.trim() ||
    typeof subject !== 'string' || !subject.trim() ||
    typeof content !== 'string' || !content.trim()
  ) {
    throw new TypeError('Recipient, subject, and email content are required');
  }

  return getEmailQueue().add(
    'send-notification-email',
    { recipient: recipient.trim(), subject: subject.trim(), content },
    options.jobId ? { jobId: options.jobId } : undefined
  );
};

module.exports = { addEmailJob };