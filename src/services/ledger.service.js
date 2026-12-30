const assert = require('node:assert/strict');
const weekday = (at) => new Date(at.getTime() + 19800000).getUTCDay();
function quote(product, at) {
  return product.week[weekday(at)] || product.price;
}
async function sale(db, shop, account, request, at, type, order) {
  assert(['paid', 'credit'].includes(type));
  if (account === 'walk-in') assert.equal(type, 'paid');
  else assert(await db.collection('accounts').findOne({ _id: account, shop }), 'Unknown account in this shop');
  const items = [];
  for (const [sku, qty] of order) {
    const p = await db.collection('products').findOne({ _id: sku, shop, active: true });
    assert(p, 'Unknown product in this shop');
    items.push({ sku, title: p.title, qty, price: quote(p, at) });
  }
  const total = items.reduce((a, x) => a + x.qty * x.price, 0);
  await db.collection('entries').insertOne({
    _id: JSON.stringify([shop, request]),
    shop,
    account,
    request,
    at,
    type,
    total,
    items,
  });
}
async function statement(db, shop, account, start, end) {
  assert(start < end);
  const rows = await db
    .collection('entries')
    .find({ shop, account, at: { $lt: end } })
    .sort({ at: 1, _id: 1 })
    .toArray();
  let opening = 0,
    sales = 0,
    received = 0,
    entryIds = [];
  for (const e of rows) {
    const bill = e.type === 'payment' ? 0 : e.total,
      cash = e.type === 'credit' ? 0 : e.total;
    if (e.at < start) opening += bill - cash;
    else {
      sales += bill;
      received += cash;
      entryIds.push(e._id);
    }
  }
  return {
    shop,
    account,
    start,
    end,
    opening,
    sales,
    received,
    due: opening + sales - received,
    entryIds,
  };
}
async function customerBills(db, userId, start, end) {
  assert.equal(typeof userId, 'string');
  const u = await db.collection('users').findOne({ _id: userId });
  assert(u);
  const links = await db.collection('accounts').find({ customer: userId, phone: u.phone, status: 'approved' }).toArray();
  return Promise.all(links.map((a) => statement(db, a.shop, a._id, start, end)));
}
module.exports = { quote, sale, statement, customerBills };
