const axios = require('axios');

const paystack = axios.create({
  baseURL: 'https://api.paystack.co',
  timeout: 15000,
  headers: {
    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY || ''}`,
    'Content-Type': 'application/json'
  }
});

module.exports = paystack;
