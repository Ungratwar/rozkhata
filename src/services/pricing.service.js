'use strict';
const { validateOffers, quoteFee } = require('./offers.service');
const { requireValue, cycles, digest } = require('./billing.service');
const refFor = (id) =>
  'REF-' +
  digest('shop:' + id)
    .slice(0, 12)
    .toUpperCase();
async function card({ db, defaults, billingCurrency, data, now }) {
  const licences = db.collection('vendorLicences');
  const pricing = db.collection('saasPricing');
  const card = await pricing.findOne({ _id: billingCurrency });
  const version = card?.version || 0;
  const prices = {},
    plans = {};
  for (const n of cycles) {
    prices[n] = card ? card.amounts[n] : defaults[n].amount;
    plans[n] = prices[n] === defaults[n].amount ? defaults[n] : { amount: prices[n] };
  }
  const offers = card?.offers || [];
  async function calculate(lic) {
    const code = data.code ?? '';
    let other;
    if (typeof code === 'string' && code.trim().toUpperCase().startsWith('REF-')) {
      const owners = await licences.find({ 'payments.0': { $exists: true } }, { projection: { _id: 1 } }).toArray();
      const match = owners.find((x) => refFor(x._id) === code.trim().toUpperCase());
      if (match)
        other = {
          id: match._id,
          referral: refFor(match._id),
          payments: [true],
        };
    }
    try {
      return quoteFee({ plans, offers }, { id: lic._id, payments: lic.payments }, data.months, code, now, other);
    } catch (e) {
      requireValue(false, e.message);
    }
  }
  return { offers, version, plans, calculate, pricing, licences };
}
async function update(ctx) {
  const { db, billingCurrency, data, now } = ctx;
  const { offers, pricing, version } = await card(ctx);
  requireValue(data.version === version, 'Prices changed. Reload and try again.', 409);
  requireValue(data.currency === billingCurrency, 'Incorrect billing currency');
  const amounts = {};
  for (const n of cycles) {
    const value = data.amounts?.[n];
    requireValue(Number.isSafeInteger(value) && value > 0 && value <= 1e12, 'Set a positive amount for each plan');
    amounts[n] = value;
  }
  let updatedOffers;
  try {
    updatedOffers = validateOffers(data.offers ?? offers).map(({ code, type, value, term, enabled, start, end }) => ({
      code,
      type,
      value,
      term,
      enabled,
      start,
      end,
    }));
  } catch (e) {
    requireValue(false, e.message);
  }
  const result = await pricing.updateOne(
    { _id: billingCurrency, version },
    {
      $set: { amounts, updated: now, offers: updatedOffers },
      $inc: { version: 1 },
    },
    { upsert: version === 0 },
  );
  requireValue(result.modifiedCount || result.upsertedCount, 'Prices changed. Reload and try again.', 409);
  return { version: version + 1 };
}
module.exports = { card, refFor, update };
