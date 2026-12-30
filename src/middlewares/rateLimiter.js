const { rateLimit } = require('express-rate-limit');
const limit = (max) =>
  rateLimit({
    limit: max,
    windowMs: 60000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Please try again later' },
  });
module.exports = { limit };
