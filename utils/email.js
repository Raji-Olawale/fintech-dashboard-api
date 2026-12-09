const { Resend } = require('resend');

const sendVerificationEmail = async (email, otp) => {
  const { RESEND_API_KEY, RESEND_FROM_EMAIL } = process.env;
  if (!RESEND_API_KEY || !RESEND_FROM_EMAIL) {
    throw new Error('RESEND_API_KEY and RESEND_FROM_EMAIL must be configured');
  }

  const resend = new Resend(RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: RESEND_FROM_EMAIL,
    to: email,
    subject: 'Verify your email address',
    text: `Your email verification code is ${otp}. It expires in 10 minutes.`,
    html: `<p>Your email verification code is <strong>${otp}</strong>.</p><p>It expires in 10 minutes.</p>`
  });
  if (error) {
    throw new Error('Resend could not deliver the verification email');
  }
};

const sendNotificationEmail = async (recipient, subject, content) => {
  const { RESEND_API_KEY, RESEND_FROM_EMAIL } = process.env;
  if (!RESEND_API_KEY || !RESEND_FROM_EMAIL) {
    throw new Error('RESEND_API_KEY and RESEND_FROM_EMAIL must be configured');
  }
  if (
    typeof recipient !== 'string' || !recipient.trim() ||
    typeof subject !== 'string' || !subject.trim() ||
    typeof content !== 'string' || !content.trim()
  ) {
    throw new TypeError('Recipient, subject, and email content are required');
  }

  const resend = new Resend(RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: RESEND_FROM_EMAIL,
    to: recipient.trim(),
    subject: subject.trim(),
    text: content
  });
  if (error) {
    throw new Error('Resend could not deliver the notification email');
  }
};

module.exports = { sendVerificationEmail, sendNotificationEmail };
