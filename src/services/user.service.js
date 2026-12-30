'use strict';
const { card, refFor } = require('./pricing.service');
const { access, requireValue } = require('./billing.service');
const upi = require('./upi.service');
const { customerBills } = require('./ledger.service');
async function summary(db, buyer, now) {
  const bills = await customerBills(db, buyer._id, new Date(0), new Date(+now + 1));
  const vendors = await Promise.all(
    bills.map(async (b) => {
      const shop = await db.collection('shops').findOne({ _id: b.shop });
      const filter = { shop: b.shop, account: b.account };
      const history = await db
        .collection('entries')
        .find(filter, { projection: { type: 1, total: 1, at: 1, items: 1 } })
        .sort({ at: -1 })
        .toArray();
      const invoices = await db
        .collection('invoices')
        .find(filter, { projection: { number: 1, due: 1, start: 1, end: 1 } })
        .toArray();
      const licence = await db.collection('vendorLicences').findOne({ _id: b.shop });
      return {
        delivery: await require('./delivery.service').customerView(db, b, shop.kind, licence, now),
        currency: licence?.currency || 'INR',
        name: shop.name,
        sales: b.sales,
        received: b.received,
        due: b.due,
        history,
        invoices,
      };
    }),
  );
  return { role: 'customer', linkCode: buyer.linkCode, vendors };
}

exports.profile = async (ctx) => {
  const { principal, query, db, now, lic, gate, billingCurrency } = ctx;
  if (principal.role === 'customer') {
    const buyer = await db.collection('customerKeys').findOne({ _id: principal.id });
    return summary(db, buyer, now);
  }
  const { plans, offers, version, licences } = await card(ctx);
  if (principal.role === 'sales') {
    const rep = await db.collection('salesPeople').findOne({ _id: principal.id, active: true });
    requireValue(rep, 'Sign in again', 401);
    const assigned = await licences.find({ source: rep._id }).toArray();
    const shops = await db
      .collection('shops')
      .find({ _id: { $in: assigned.map((l) => l._id) } })
      .toArray();
    return {
      role: 'sales',
      id: rep._id,
      name: rep.name,
      shops: shops.map((s) => s.name),
    };
  }
  if (principal.role === 'vendor') {
    const shop = await db.collection('shops').findOne({ _id: lic._id });
    requireValue(shop, 'Shop unavailable', 403);
    return {
      role: 'vendor',
      payments: lic.payments,
      offers: offers.filter((x) => x.enabled),
      kind: shop.kind,
      proofs: (await upi.list(db, lic._id, now)).map(({ status, ref, reason, amount, created }) => ({
        status,
        ref,
        reason,
        amount,
        created,
      })),
      referral: lic.payments.length ? refFor(lic._id) : null,
      currency: lic.currency,
      billingCurrency,
      name: shop.name,
      months: lic.months,
      plans,
      now,
      ...gate,
    };
  }
  requireValue(principal.role === 'admin', 'Access denied', 403);
  const shops = await db.collection('shops').find().toArray();
  const vendors = await Promise.all(
    shops.map(async (s) => {
      const l = await licences.findOne({ _id: s._id });
      const owner = await db.collection('users').findOne({ _id: s.owner });
      return {
        referral: refFor(s._id),
        ownerName: owner?.name,
        phone: owner?.phone,
        currency: l?.currency || 'INR',
        payments: l?.payments || [],
        source: l?.source,
        registered: l?.registered,
        claimed: l?.claimed,
        id: s._id,
        name: s.name,
        kind: s.kind,
        provisioned: !!l,
        months: l?.months || 1,
        ...access(l, now),
        latest: l?.payments.at(-1),
      };
    }),
  );
  const staff = await db
    .collection('salesPeople')
    .find({}, { projection: { tokenHash: 0 } })
    .map((person) => require('../models/plugins').toJSON(person, ['_id', 'name', 'active', 'phone', 'created']))
    .toArray();
  if (query.list)
    return require('./directory.service')(query, {
      vendors,
      staff,
      proofs: query.list === 'proofs' ? await upi.list(db, null, now) : [],
    });
  return {
    role: 'admin',
    upi: await db.collection('upiSettings').findOne({ _id: 'INR' }),
    proofs: await upi.list(db, null, now),
    offers,
    version,
    billingCurrency,
    vendors,
    plans,
    staff,
  };
};
