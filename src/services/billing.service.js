'use strict';
const { randomUUID, randomBytes, createHash } = require('node:crypto');
const digest = (s) => createHash('sha256').update(s).digest('hex');
const ApiError = require('../utils/ApiError');
const DAY = 86400000,
  IST = 19800000;
const cycles = [1, 3, 6, 12];
function requireValue(ok, message, status = 400) {
  if (!ok) throw new ApiError(status, message);
}
function plusMonths(start, n) {
  requireValue(cycles.includes(n), 'Choose a supported billing cycle');
  const d = new Date(+start + IST),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return new Date(+d - IST);
}
function access(lic, now) {
  const end = lic?.paidUntil;
  if (!end)
    return {
      status: 'unpaid',
      paymentOnly: true,
      paidUntil: null,
      lockAt: null,
    };
  const lockAt = new Date(+end + 3 * DAY);
  const status = now < end ? 'active' : now < lockAt ? 'grace' : 'expired';
  return { status, paymentOnly: status === 'expired', paidUntil: end, lockAt };
}
function clean(x) {
  requireValue(typeof x === 'string' && x.trim().length > 0 && x.length <= 100, 'Check form fields');
  return x.trim();
}
async function register(db, input, now, source) {
  const shop = clean(input.shop),
    name = clean(input.name),
    kind = clean(input.kind),
    months = input.months;
  const phone = require('../utils/phone')(input.phone);
  requireValue(
    cycles.includes(months) && ['tea', 'cart', 'press', 'general', 'canteen', 'water', 'milk'].includes(kind),
    'Invalid category or term',
  );
  const users = db.collection('users'),
    shops = db.collection('shops');
  const existing = await users.findOne({ phone });
  requireValue(!existing, 'Mobile already registered. Link existing identities separately.', 409);
  const owner = randomUUID(),
    id = randomUUID();
  await users.insertOne({ _id: owner, phone, name });
  try {
    await shops.insertOne({ _id: id, owner, name: shop, kind });
    return await provision(db, id, months, now, source, input.currency);
  } catch (e) {
    await shops.deleteOne({ _id: id });
    await users.deleteOne({ _id: owner });
    throw e;
  }
}
async function provision(db, id, months, now, source, currency = 'INR') {
  requireValue(['INR', 'MMK', 'USD'].includes(currency), 'Unsupported currency');
  requireValue(
    typeof id === 'string' && cycles.includes(months) && (await db.collection('shops').findOne({ _id: id })),
    'Invalid shop',
  );
  const token = randomBytes(32).toString('hex');
  await db.collection('vendorLicences').insertOne({
    _id: id,
    currency,
    source,
    claimed: false,
    tokenHash: digest(token),
    months,
    registered: now,
    paidUntil: null,
    payments: [],
  });
  return { id, token };
}
async function confirmPayment(db, input, now, quote, currency, lic) {
  const id = clean(input.id),
    ref = clean(input.ref).toUpperCase(),
    months = input.months;
  requireValue(
    /^[A-Z0-9_-]{5,80}$/.test(ref),
    'Use a unique payment reference of 5–80 letters, numbers, underscores or hyphens',
  );
  requireValue(
    cycles.includes(months) && quote.amount === input.amount && input.amount > 0,
    'Amount does not match the configured price',
  );
  const licences = db.collection('vendorLicences');
  requireValue(lic, 'Unknown vendor', 404);
  const start = lic.paidUntil > now ? lic.paidUntil : now,
    end = plusMonths(start, months);
  const receipt = {
    ...quote,
    currency,
    ref,
    months,
    start,
    end,
    amount: input.amount,
    confirmed: now,
  };
  const r = await licences.updateOne(
    { _id: id, paidUntil: lic.paidUntil, 'payments.ref': { $ne: ref } },
    { $push: { payments: receipt }, $set: { months, paidUntil: end } },
  );
  requireValue(r.modifiedCount === 1, 'Already processed or account changed. Refresh.', 409);
  return receipt;
}
module.exports = {
  cycles,
  access,
  register,
  confirmPayment,
  provision,
  digest,
  requireValue,
  plusMonths,
};
