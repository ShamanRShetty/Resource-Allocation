const { randomUUID } = require('node:crypto');
const log = require('../utilities/logger');

module.exports = function requestContext(req, res, next) {
  const supplied = req.get('X-Request-Id');
  req.id = /^[\w.-]{1,100}$/.test(supplied || '') ? supplied : randomUUID();
  res.set('X-Request-Id', req.id);
  const start = performance.now();
  res.once('finish', () => {
    log(
      'http.request',
      {
        requestId: req.id,
        method: req.method,
        route: res.locals.route || req.route?.path || 'unmatched',
        status: res.statusCode,
        durationMs: Math.round(performance.now() - start)
      },
      res.statusCode >= 500 ? 'error' : 'info'
    );
  });
  next();
};
