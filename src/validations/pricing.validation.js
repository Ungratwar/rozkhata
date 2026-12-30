'use strict';
const { J, id, amount } = require('./custom.validation');
const offer = J.object({
  code: id,
  type: J.string().valid('percent', 'flat').required(),
  term: J.number().valid(0, 1, 3, 6, 12).required(),
  value: amount,
  enabled: J.boolean().required(),
  start: J.string().allow('').required(),
  end: J.string().allow('').required(),
});
exports.update = J.object({
  currency: id,
  version: J.number().integer().min(0).required(),
  amounts: J.object({ 1: amount, 3: amount, 6: amount, 12: amount }).required(),
  offers: J.array().items(offer).max(500),
});
