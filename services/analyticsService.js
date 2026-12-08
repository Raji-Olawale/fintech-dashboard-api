const AnalyticsEvent = require('../models/AnalyticsEvent');
const logger = require('../config/logger');

const trackEvent = async (eventType, userId = null, requestId) => {
  try {
    return await AnalyticsEvent.create({ eventType, userId: userId || null });
  } catch (error) {
    logger.error({ err: error, eventType, userId, requestId }, 'Could not record analytics event');
    return null;
  }
};

module.exports = { trackEvent };