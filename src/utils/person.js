'use strict';
const { randomBytes } = require('node:crypto');
const { requireValue: check } = require('../services/billing.service');
const secret = () => randomBytes(32).toString('hex');
function field(v) {
  check(typeof v === 'string' && v.trim().length && v.length <= 100, 'Check required fields');
  return v.trim();
}
function person(data) {
  const phone = require('./phone')(data.phone);
  return { phone, name: field(data.name) };
}
module.exports = { person, field, secret };
