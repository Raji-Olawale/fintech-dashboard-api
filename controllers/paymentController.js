const crypto = require('crypto');
const axios = require('axios');
const mongoose = require('mongoose');
const paystack = require('../config/paystack');
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const logger = require('../config/logger');
const { addEmailJob } = require('../queues/addEmailJob');

const queuePaymentConfirmation = async (payment, user, requestId) => {
  if (!user?.email) return;

  try {
    await addEmailJob(
      user.email,
      'Deposit confirmed',
      `Your deposit of ${payment.currency} ${payment.amount.toFixed(2)} has been confirmed. Reference: ${payment.reference}. Your updated balance is ${user.balance}.`,
      { jobId: `payment-confirmation-${payment._id.toString()}` }
    );
  } catch (error) {
    logger.error({
      err: error,
      paymentId: payment._id.toString(),
      requestId
    }, 'Could not queue payment confirmation email');
  }
};

const paymentFailure = (error) => {
  const status = error.response?.status;
  const code = error.code;

  if (status === 401 || status === 403 || !process.env.PAYSTACK_SECRET_KEY) {
    return { status: 503, message: 'Payment service is not configured correctly. Please try again later.' };
  }
  if (status === 429) {
    return { status: 503, message: 'Payment service is busy. Please try again shortly.' };
  }
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
    return { status: 504, message: 'Payment service timed out. Please try again.' };
  }
  if (axios.isAxiosError(error) && !error.response) {
    return { status: 502, message: 'Could not reach the payment service. Please try again.' };
  }
  return { status: 502, message: 'Payment service could not process the request. Please try again.' };
};

const logProviderFailure = (operation, error) => {
  console.error(`Paystack ${operation} request failed:`, {
    status: error.response?.status,
    code: error.code
  });
};

const initializePayment = async (req, res) => {
  const amount = req.body?.amount;
  const kobo = typeof amount === 'number' && Number.isFinite(amount) ? Math.round(amount * 100) : NaN;
  if (
    !Number.isSafeInteger(kobo) ||
    kobo <= 0 ||
    Math.abs(amount * 100 - kobo) > 1e-7
  ) {
    return res.status(400).json({ message: 'Enter a valid deposit amount with no more than two decimal places' });
  }
  if (!process.env.PAYSTACK_SECRET_KEY) {
    console.error('PAYSTACK_SECRET_KEY is not configured');
    return res.status(503).json({ message: 'Payment service is temporarily unavailable' });
  }

  let payment;
  try {
    const user = await User.findById(req.user._id).select('email');
    if (!user) {
      return res.status(404).json({ message: 'User account could not be found' });
    }

    const reference = `ns_${crypto.randomUUID()}`;
    payment = await Transaction.create({
      user: user._id,
      type: 'deposit',
      amount: kobo / 100,
      description: 'Paystack deposit',
      status: 'pending',
      reference,
      currency: 'NGN',
      provider: 'paystack'
    });

    const callbackUrl = process.env.PAYSTACK_CALLBACK_URL ||
      `${(process.env.FRONTEND_URL || 'http://localhost:5500/Frontend').replace(/\/+$/, '')}/html/paystack-callback.html`;
    const response = await paystack.post('/transaction/initialize', {
      email: user.email,
      amount: kobo,
      reference,
      currency: 'NGN',
      callback_url: callbackUrl
    });

    const result = response.data?.data;
    let authorizationUrl;
    try {
      authorizationUrl = new URL(result?.authorization_url);
    } catch {
      authorizationUrl = null;
    }

    if (
      response.data?.status !== true ||
      result?.reference !== reference ||
      !authorizationUrl ||
      authorizationUrl.protocol !== 'https:'
    ) {
      await Transaction.updateOne(
        { _id: payment._id, status: 'pending' },
        { $set: { status: 'failed' } }
      );
      console.error('Paystack returned an invalid initialization response');
      return res.status(502).json({ message: 'Could not start payment. Please try again.' });
    }

    return res.status(201).json({
      message: 'Payment initialized successfully',
      authorizationUrl: authorizationUrl.toString(),
      reference
    });
  } catch (error) {
    if (payment && axios.isAxiosError(error) && error.response?.status >= 400 && error.response.status < 500) {
      await Transaction.updateOne(
        { _id: payment._id, status: 'pending' },
        { $set: { status: 'failed' } }
      ).catch((updateError) => {
        console.error('Could not mark failed Paystack initialization:', updateError);
      });
    }
    if (axios.isAxiosError(error)) {
      logProviderFailure('initialize', error);
      const failure = paymentFailure(error);
      return res.status(failure.status).json({ message: failure.message });
    }
    console.error('Could not initialize payment:', error);
    return res.status(500).json({ message: 'Could not initialize payment' });
  }
};

const verifyPayment = async (req, res) => {
  const { reference } = req.body || {};
  if (typeof reference !== 'string' || reference.length < 1 || reference.length > 100) {
    return res.status(400).json({ message: 'A valid payment reference is required' });
  }

  try {
    const payment = await Transaction.findOne({
      user: req.user._id,
      reference,
      type: 'deposit',
      provider: 'paystack'
    });
    if (!payment) {
      return res.status(404).json({ message: 'Payment could not be found for this account' });
    }
    if (payment.status === 'completed') {
      const user = await User.findById(req.user._id).select('balance email');
      await queuePaymentConfirmation(payment, user, req.id);
      return res.status(200).json({
        message: 'Payment has already been verified',
        reference,
        balance: user?.balance
      });
    }
    if (payment.status !== 'pending') {
      return res.status(409).json({ message: 'This payment cannot be verified' });
    }
    if (!process.env.PAYSTACK_SECRET_KEY) {
      console.error('PAYSTACK_SECRET_KEY is not configured');
      return res.status(503).json({ message: 'Payment service is temporarily unavailable' });
    }

    const response = await paystack.get(`/transaction/verify/${encodeURIComponent(reference)}`);
    const result = response.data?.data;
    const expectedKobo = Math.round(payment.amount * 100);
    if (
      response.data?.status !== true ||
      result?.reference !== payment.reference ||
      Number(result?.amount) !== expectedKobo ||
      result?.currency !== payment.currency ||
      result?.status !== 'success'
    ) {
      return res.status(409).json({ message: 'Payment could not be confirmed as successful' });
    }

    const session = await mongoose.startSession();
    let verificationResult;
    try {
      verificationResult = await session.withTransaction(async () => {
        const completedPayment = await Transaction.findOneAndUpdate(
          { _id: payment._id, user: req.user._id, status: 'pending' },
          { $set: { status: 'completed', paidAt: new Date() } },
          { new: true, session }
        );

        if (!completedPayment) {
          const currentPayment = await Transaction.findById(payment._id).session(session);
          if (!currentPayment || currentPayment.status !== 'completed') {
            throw new Error('Payment status changed before it could be credited');
          }
          const currentUser = await User.findById(req.user._id).select('balance email').session(session);
          if (!currentUser) {
            throw new Error('User account was not found while verifying payment');
          }
          return { user: currentUser, alreadyCompleted: true };
        }

        const creditedUser = await User.findByIdAndUpdate(
          req.user._id,
          { $inc: { balance: payment.amount } },
          { new: true, runValidators: true, session }
        ).select('balance email');
        if (!creditedUser) {
          throw new Error('User account was not found while crediting payment');
        }
        return { user: creditedUser, alreadyCompleted: false };
      });
    } finally {
      await session.endSession();
    }

    await queuePaymentConfirmation(payment, verificationResult.user, req.id);

    return res.status(200).json({
      message: verificationResult.alreadyCompleted
        ? 'Payment has already been verified'
        : 'Payment verified successfully',
      reference,
      balance: verificationResult.user.balance
    });
  } catch (error) {
    if (axios.isAxiosError(error)) {
      logProviderFailure('verification', error);
      const failure = paymentFailure(error);
      return res.status(failure.status).json({ message: failure.message });
    }
    if (error.code === 20 || /transaction numbers are only allowed/i.test(error.message || '')) {
      console.error('Payment verification requires MongoDB transactions; configure MongoDB as a replica set.');
      return res.status(503).json({
        message: 'Payment verification is temporarily unavailable. Please try again later.'
      });
    }
    console.error('Could not verify payment:', error);
    return res.status(500).json({ message: 'Could not verify payment' });
  }
};

module.exports = { initializePayment, verifyPayment };
