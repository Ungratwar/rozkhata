'use strict';
const upi = require('./upi.service');
const { confirmPayment, requireValue } = require('./billing.service');
const { card } = require('./pricing.service');
exports.configure = ({ db, data, now }) => upi.configure(db, data, now);
exports.review = async ({ db, data, now }) => {
  if (data.verified === true && data.shop === undefined && typeof data.id === 'string')
    data.shop = (await db.collection('paymentProofs').findOne({ _id: data.id }, { projection: { shop: 1 } }))?.shop;
  return upi.review(db, data, now);
};
exports.image = async ({ db, data }) => {
  requireValue(typeof data.id === 'string', 'Invalid proof');
  const proof = await db.collection('paymentProofs').findOne({ _id: data.id }, { projection: { screenshot: 1 } });
  requireValue(proof, 'Proof unavailable', 404);
  return proof;
};
exports.proof = async (ctx) => {
  const { billingCurrency, db, lic, data, now } = ctx;
  const { calculate } = await card(ctx);
  requireValue(billingCurrency === 'INR', 'UPI requires INR billing');
  return upi.submit(db, lic, data, await calculate(lic), now);
};
exports.quote = async (ctx) => {
  const { billingCurrency, db, lic, data, principal } = ctx;
  const { calculate, licences } = await card(ctx);
  if (principal.role === 'admin') {
    requireValue(typeof data.id === 'string', 'Choose a vendor');
    const licence = await licences.findOne({ _id: data.id });
    requireValue(licence, 'Unknown vendor', 404);
    return calculate(licence);
  }
  const quote = await calculate(lic);
  if (!data.checkout) return quote;
  requireValue(billingCurrency === 'INR', 'UPI requires INR billing');
  return upi.checkout(db, lic, quote, data.months);
};
exports.confirm = async (ctx) => {
  const { db, data, now, billingCurrency } = ctx;
  const { calculate, licences, version } = await card(ctx);
  requireValue(typeof data.id === 'string', 'Choose a vendor');
  const licence = await licences.findOne({ _id: data.id });
  requireValue(licence, 'Unknown vendor', 404);
  const quote = await calculate(licence);
  if (typeof data.ref === 'string')
    requireValue(
      !(await db.collection('paymentProofs').findOne({
        ref: data.ref.trim().toUpperCase(),
        status: { $in: ['Pending', 'Activating'] },
      })),
      'Verify this submission in UPI payments',
      409,
    );
  requireValue(data.version === undefined || data.version === version, 'Reload prices and verify the amount again.', 409);
  return await confirmPayment(db, data, now, quote, billingCurrency, licence);
};
