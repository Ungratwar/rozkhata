const logger = require('./logger');
module.exports = (req, res, next) => {
  const start = Date.now();
  res.once('finish', () =>
    logger.info('http', {
      requestId: res.locals.requestId,
      method: req.method,
      status: res.statusCode,
      ms: Date.now() - start,
    }),
  );
  next();
};
