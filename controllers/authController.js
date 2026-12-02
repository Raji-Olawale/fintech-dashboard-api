const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendVerificationEmail } = require('../utils/email');

const getJwtSecret = () => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be configured');
  }
  return process.env.JWT_SECRET;
};

const hashOtp = (otp) =>
  crypto.createHmac('sha256', getJwtSecret()).update(otp).digest('hex');

const createToken = (user) => {
  return jwt.sign(
    { userId: user._id.toString(), role: user.role },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );
};

const sendOtp = async (user) => {
  const otp = crypto.randomInt(100000, 1000000).toString();
  user.emailOtpHash = hashOtp(otp);
  user.emailOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
  user.emailOtpAttempts = 0;
  await user.save();
  try {
    await sendVerificationEmail(user.email, otp);
  } catch (error) {
    const deliveryError = new Error('Verification email delivery failed');
    deliveryError.code = 'EMAIL_DELIVERY_FAILED';
    deliveryError.cause = error;
    throw deliveryError;
  }
};

const handleError = (res, error, message) => {
  console.error(`${message}:`, error);
  return res.status(500).json({ message });
};

const register = async (req, res) => {
  try {
    getJwtSecret();
    const { username, email, password } = req.body;
    if (
      typeof username !== 'string' ||
      !username.trim() ||
      typeof email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' ||
      password.length < 8
    ) {
      return res.status(400).json({
        message: 'A username, valid email, and password of at least 8 characters are required'
      });
    }

    const user = new User({ username: username.trim(), email: email.trim(), password });
    await user.save();
    // await sendOtp(user);

    return res.status(201).json({
      message: 'Registration successful. Verify your email with the code we sent.',
      token: createToken(user),
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        isEmailVerified: user.isEmailVerified
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Username or email is already registered' });
    }
    return handleError(res, error, 'Registration failed');
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    // if (!user.isEmailVerified) {
    //   return res.status(403).json({ message: 'Please verify your email before logging in' });
    // }

    return res.status(200).json({
      token: createToken(user),
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
      }
    });
  } catch (error) {
    return handleError(res, error, 'Login failed');
  }
};

// const verifyEmail = async (req, res) => {
//   try {
//     const { email, otp } = req.body;
//     if (typeof email !== 'string' || typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
//       return res.status(400).json({ message: 'A valid email and 6-digit verification code are required' });
//     }

//     const user = await User.findOne({ email: email.trim().toLowerCase() })
//       .select('+emailOtpHash +emailOtpExpires +emailOtpAttempts');
//     if (user && user.emailOtpAttempts >= 5) {
//       return res.status(429).json({ message: 'Too many verification attempts. Request a new code.' });
//     }
//     if (
//       !user ||
//       !user.emailOtpHash ||
//       !user.emailOtpExpires ||
//       user.emailOtpExpires.getTime() <= Date.now() ||
//       !/^[a-f\d]{64}$/i.test(user.emailOtpHash) ||
//       !crypto.timingSafeEqual(Buffer.from(user.emailOtpHash), Buffer.from(hashOtp(otp)))
//     ) {
//       if (user) {
//         user.emailOtpAttempts = (user.emailOtpAttempts || 0) + 1;
//         await user.save();
//       }
//       return res.status(400).json({ message: 'Invalid or expired verification code' });
//     }

//     user.isEmailVerified = true;
//     user.emailOtpHash = undefined;
//     user.emailOtpExpires = undefined;
//     user.emailOtpAttempts = 0;
//     await user.save();

//     return res.status(200).json({ message: 'Email verified successfully' });
//   } catch (error) {
//     return handleError(res, error, 'Email verification failed');
//   }
// };

// const resendVerification = async (req, res) => {
//   try {
//     const { email } = req.body;
//     if (typeof email !== 'string' || !email.trim()) {
//       return res.status(400).json({ message: 'Email is required' });
//     }

//     const user = await User.findOne({ email: email.trim().toLowerCase() });
//     if (!user) {
//       return res.status(404).json({ message: 'No account found for this email' });
//     }
//     if (user.isEmailVerified) {
//       return res.status(400).json({ message: 'Email is already verified' });
//     }

//     await sendOtp(user);
//     return res.status(200).json({ message: 'A new verification code has been sent' });
//   } catch (error) {
//     if (error.code === 'EMAIL_DELIVERY_FAILED') {
//       console.error('Email verification delivery failed:', error);
//       return res.status(503).json({ message: 'The verification email could not be sent. Please try again later.' });
//     }
//     return handleError(res, error, 'Could not resend verification email');
//   }
// };

module.exports = { register, login /*, verifyEmail, resendVerification */   };
