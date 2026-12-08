const { randomUUID } = require('node:crypto');
const pinoHttp = require('pino-http');
const logger = require('../config/logger');

module.exports = pinoHttp({
  logger,
  genReqId(req, res) {
    const requestId = randomUUID();
    res.setHeader('X-Request-Id', requestId);
    return requestId;
  },
  customLogLevel(_req, res, error) {
    if (error || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  serializers: {
    req(req) {
      let path = req.url;
      try {
        path = new URL(req.url, 'http://localhost').pathname;
      } catch {
        path = '/';
      }
      return { id: req.id, method: req.method, path };
    },
    res(res) {
      return { statusCode: res.statusCode };
    }
  }
});