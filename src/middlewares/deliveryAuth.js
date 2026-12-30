'use strict';
const { requireValue: check } = require('../services/billing.service');
const catchAsync = require('../utils/catchAsync');
function authorize(db, role) {
  return catchAsync(async (req, res, next) => {
    const { principal, gate } = res.locals.ctx;
    check(principal.role === role, 'Role unavailable', 403);
    if (role === 'vendor') {
      check(gate && !gate.paymentOnly, 'Payment required', 402);
      res.locals.actor = await db.collection('shops').findOne({ _id: principal.id });
      check(res.locals.actor, 'Shop unavailable', 403);
    } else res.locals.actor = { _id: principal.id };
    next();
  });
}
module.exports = { authorize };
