'use strict';
const { access, requireValue: check } = require('../services/billing.service');
module.exports = (ctx) => {
  const { db, clock } = ctx;
  const authenticate = require('../config/passport')(ctx);
  return async (req, res, next) => {
    const principal = await authenticate(req);
    const now = clock();
    res.locals.principal = { role: principal.role, id: principal.id };
    res.locals.ctx = { db, now, principal: res.locals.principal };
    if (principal.role === 'vendor') {
      const lic = await db.collection('vendorLicences').findOne({
        _id: principal.id,
        tokenHash: principal.owner,
        claimed: true,
      });
      check(lic, 'Sign in again', 401);
      res.locals.ctx.lic = lic;
      res.locals.ctx.gate = access(lic, now);
    }
    next();
  };
};
module.exports.allow =
  (roles, subscription = false) =>
  (req, res, next) => {
    const { principal, gate } = res.locals.ctx;
    check(
      roles.includes(principal.role),
      'Access denied',
      principal.role === 'vendor' || principal.role === 'admin' ? 404 : 403,
    );
    if (subscription) check(gate && !gate.paymentOnly, 'Payment required', 402);
    next();
  };
