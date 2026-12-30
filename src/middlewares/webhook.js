'use strict';
const { createHmac, timingSafeEqual } = require('node:crypto');
const { requireValue: check, digest } = require('../services/billing.service');
module.exports = (policy) => (req, res, next) => {
  const secret = process.env.BANK_WEBHOOK_SECRET;
  if (secret) {
    const epoch = req.get('x-bank-timestamp') || '',
      sig = req.get('x-bank-signature') || '';
    check(
      req.rawBody &&
        /^\d{10}$/.test(epoch) &&
        Math.abs(Date.now() / 1000 - Number(epoch)) <= 300 &&
        /^[a-f0-9]{64}$/.test(sig),
      'Invalid bank signature',
      401,
    );
    const expected = createHmac('sha256', secret)
      .update(epoch + '.')
      .update(req.rawBody)
      .digest();
    check(timingSafeEqual(expected, Buffer.from(sig, 'hex')), 'Invalid bank signature', 401);
  } else {
    const legacy = process.env.BANK_FEED_KEY;
    check(
      !policy.production &&
        legacy &&
        timingSafeEqual(Buffer.from(digest(legacy)), Buffer.from(digest(req.get('x-bank-key') || ''))),
      'Bank connector access required',
      401,
    );
  }
  res.locals.principal = { role: 'connector', id: 'bank' };
  next();
};
