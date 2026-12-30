'use strict';
const { randomUUID } = require('node:crypto');
const { requireValue: check } = require('./billing.service');
const { person, field } = require('../utils/person');
const { quote, sale: recordSale } = require('./ledger.service');
const model = require('../models/catalogue.model');
exports.shop = async ({ db, principal: { id: shop }, now }) => {
  const { products, accounts } = model(db);
  const items = await products.find({ shop }).toArray();
  return {
    items: items.map((p) => ({ ...p, current: quote(p, now) })),
    accounts: await accounts.find({ shop }).toArray(),
  };
};
exports.product = async ({ db, principal: { id: shop }, data }) => {
  const { products } = model(db);
  const { kind } = await db.collection('shops').findOne({ _id: shop });
  check(data.kind === undefined || data.kind === kind, 'Business type is fixed at onboarding');
  if (data.id) check(await products.findOne({ _id: field(data.id), shop }), 'Item not found', 404);
  if (kind === 'milk') {
    check(['250 ml', '500 ml', '1 L', '2 L', '5 L'].includes(data.unit), 'Select a milk pack size');
    data.category = 'Milk';
    data.title = field(data.title).replace(/ · [0-9]+ (L|ml)$/, '') + ' · ' + data.unit;
  }
  if (kind === 'water') {
    check(typeof data.unit === 'string' && /^[1-9]\d{0,3} (L|ml)$/.test(data.unit), 'Choose a valid container size');
    data.category = 'Water';
    data.title = field(data.title).replace(/ · [0-9]+ (L|ml)$/, '') + ' · ' + data.unit;
  }
  if (kind === 'press') {
    check(['Newspaper', 'Magazine'].includes(data.category), 'Choose a publication type');
    data.unit = data.category === 'Newspaper' ? 'copy' : 'issue';
    check(
      ['daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'annual', 'other'].includes(data.frequency),
      'Choose issue frequency',
    );
    check(
      Array.isArray(data.week) && data.week.length === 7 && data.week.every((v) => Number.isSafeInteger(v) && v >= 0),
      'Check daily prices',
    );
  } else {
    check(!data.frequency || data.frequency === 'none', 'Frequency is only for publications');
    check(!data.week, 'Weekday prices are only for publications');
  }
  const p = {
    title: field(data.title),
    category: field(data.category),
    unit: field(data.unit),
    price: data.price,
    frequency: data.frequency || 'none',
    week: data.week || Array(7).fill(0),
    active: true,
  };
  if (data.id) {
    if (!data.week) delete p.week;
    if (!data.frequency) delete p.frequency;
    const r = await products.updateOne({ shop, _id: field(data.id) }, { $set: p });
    check(r.matchedCount, 'Item not found', 404);
  } else await products.insertOne({ ...p, shop, _id: randomUUID() });
  return { ok: true };
};
exports.account = async ({ db, principal: { id: shop }, data }) => {
  const { accounts } = model(db);
  await accounts.insertOne({
    _id: randomUUID(),
    shop,
    ...person(data),
    customer: null,
    status: 'pending',
  });
  return { ok: true };
};
exports.approve = async ({ db, principal: { id: shop }, data }) => {
  const { accounts } = model(db);
  const a = await accounts.findOne({ _id: field(data.id), shop });
  const c = await db.collection('customerKeys').findOne({ linkCode: field(data.code).toUpperCase() });
  check(
    a && c && (await db.collection('users').findOne({ _id: c._id, phone: a.phone })),
    'Mobile and link code must match',
    400,
  );
  await accounts.updateOne({ shop, _id: a._id }, { $set: { customer: c._id, status: 'approved' } });
  return { ok: true };
};
exports.sale = async ({ db, principal: { id: shop }, data, now }) => {
  const id = field(data.account),
    sku = field(data.sku);
  check(
    Number.isSafeInteger(data.qty) && data.qty > 0 && data.qty <= 10000 && ['paid', 'credit'].includes(data.type),
    'Invalid quantity or sale type',
  );
  try {
    check(!field(data.request).startsWith('delivery:'), 'Reserved sale key');
    await recordSale(db, shop, id, field(data.request), now, data.type, [[sku, data.qty]]);
  } catch (e) {
    if (e.code === 'ERR_ASSERTION') check(false, 'Check product and customer');
    throw e;
  }
  return { ok: true };
};

exports.dashboard = async ({ db, lic }) => {
  const counts = {};
  for (const name of ['accounts', 'products', 'entries', 'invoices'])
    counts[name] = await db.collection(name).countDocuments({ shop: lic._id });
  return counts;
};
