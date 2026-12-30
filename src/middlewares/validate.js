'use strict';
const { requireValue: check } = require('../services/billing.service');
function inspect(value, depth = 0) {
  check(depth <= 12, 'Request is nested too deeply');
  if (!value || typeof value !== 'object') return;
  for (const key of Object.keys(value)) {
    check(
      !key.startsWith('$') && !key.includes('.') && !['__proto__', 'constructor', 'prototype'].includes(key),
      'Invalid field name',
    );
    inspect(value[key], depth + 1);
  }
}
exports.inspect = (req, res, next) => {
  try {
    inspect(req.body);
    inspect(req.query);
    next();
  } catch (error) {
    next(error);
  }
};
exports.validate = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(req.body || {}, {
    convert: false,
    allowUnknown: false,
  });
  if (error)
    return res.status(400).json({
      error: 'Check ' + (error.details[0].path.join('.') || 'request'),
    });
  res.locals.input = value;
  next();
};
