'use strict';
const { requireValue: check } = require('../services/billing.service');
const enabled = async (db, shop) => !!(await db.collection('deliverySettings').findOne({ _id: shop }))?.enabled;
function fresh(shop, account) {
  return {
    _id: account,
    shop,
    revision: 0,
    read: 0,
    extras: [],
    plans: [],
    away: [],
    orders: [],
    events: [],
    drops: [],
  };
}
async function save(db, doc) {
  const r = await db
    .collection('deliveryAccounts')
    .replaceOne({ _id: doc._id, shop: doc.shop, revision: doc.revision - 1 }, doc, { upsert: doc.revision === 1 });
  check(r.matchedCount || r.upsertedCount, 'Requirements changed. Refresh and retry.', 409);
}
async function getAccount(db, account, filter) {
  check(typeof account === 'string', 'Choose a linked account');
  const a = await db.collection('accounts').findOne({ _id: account, status: 'approved', ...filter });
  check(a, 'Approved account required', 403);
  const user = await db.collection('users').findOne({ _id: a.customer, phone: a.phone });
  check(user, 'Check the linked mobile number', 403);
  const doc = (await db.collection('deliveryAccounts').findOne({ _id: account, shop: a.shop })) || fresh(a.shop, account);
  return { a, doc };
}
const menu = async (db, shop) => db.collection('products').find({ shop, active: true }).toArray();
module.exports = { enabled, fresh, save, getAccount, menu };
