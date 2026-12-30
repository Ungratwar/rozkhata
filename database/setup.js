const { MongoClient } = require('mongodb'),
  assert = require('node:assert/strict');
const { init, defs } = require('../src/models/index'),
  { quote, sale, statement, customerBills } = require('../src/services/ledger.service');
const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017', { serverSelectionTimeoutMS: 5000 });
const action = process.argv[2],
  db = client.db(process.env.ROZ_DB || (action === 'init' ? 'rozkhata' : 'rozkhata_demo'));
const at = (d) => new Date(d + 'T00:00:00+05:30'),
  start = at('2026-12-01'),
  end = at('2027-01-01');
const kinds = ['tea', 'press', 'cart', 'canteen', 'general', 'water', 'milk'];
const phone = '+919999999990';
async function demo() {
  for (const n of Object.keys(defs))
    assert.equal(await db.collection(n).countDocuments({}, { limit: 1 }), 0, 'Demo needs empty collections');
  await db.collection('users').insertMany([
    { _id: 'buyer', phone, name: 'Sample customer' },
    ...kinds.map((s, i) => ({
      _id: 'owner-' + s,
      phone: '+91999999999' + (i + 1),
      name: 'Demo owner ' + i,
    })),
  ]);
  await db.collection('shops').insertMany(
    kinds.map((s, i) => ({
      _id: s,
      kind: s,
      name: ['Tea Corner', 'City News', 'Food Cart', 'Office Canteen', 'General Store', 'Water Supply', 'Morning Dairy'][i],
      owner: 'owner-' + s,
    })),
  );
  const randomHash = () => require('node:crypto').randomBytes(32).toString('hex');
  await db.collection('customerKeys').insertOne({
    _id: 'buyer',
    tokenHash: randomHash(),
    linkCode: randomHash().slice(0, 16),
  });
  await db.collection('salesPeople').insertOne({
    _id: 'SAL-SAMPLE',
    name: 'Demo Sales',
    phone: '+919999999996',
    created: start,
    tokenHash: randomHash(),
    active: true,
  });
  await db.collection('saasPricing').insertOne({
    _id: 'INR',
    version: 1,
    updated: start,
    amounts: { 1: 9900, 3: 27900, 6: 54900, 12: 99900 },
    offers: [
      {
        code: 'WELCOME10',
        type: 'percent',
        value: 1000,
        term: 0,
        start: '',
        end: '',
        enabled: true,
      },
      {
        code: 'REFERRAL',
        type: 'percent',
        value: 1500,
        term: 0,
        start: '',
        end: '',
        enabled: true,
      },
    ],
  });
  await db.collection('vendorLicences').insertMany(
    kinds.map((shop, i) => ({
      _id: shop,
      source: ['SAL-SAMPLE', 'direct', 'admin', 'SAL-SAMPLE', 'direct', 'admin', 'direct'][i],
      claimed: i < 4,
      registered: start,
      tokenHash: randomHash(),
      currency: 'INR',
      months: 1,
      paidUntil: i < 4 ? end : null,
      payments:
        i >= 4
          ? []
          : [
              {
                ref: 'DEMO-' + i,
                currency: 'INR',
                months: 1,
                base: 9900,
                discount: i === 0 ? 990 : 0,
                amount: i === 0 ? 8910 : 9900,
                code: i === 0 ? 'WELCOME10' : '',
                confirmed: start,
                start,
                end,
              },
            ],
    })),
  );
  await db.collection('accounts').insertMany(
    kinds.map((s, i) => ({
      _id: 'a-' + s,
      shop: s,
      name: 'Sample customer',
      phone,
      customer: i < 2 ? 'buyer' : null,
      status: i < 2 ? 'approved' : 'pending',
    })),
  );
  const product = (shop, _id, title, category, unit, price, frequency = 'none', sun = 0) => ({
    _id,
    shop,
    title,
    category,
    unit,
    price,
    frequency,
    week: [sun, 0, 0, 0, 0, 0, 0],
    active: true,
  });
  await db
    .collection('products')
    .insertMany([
      product('milk', 'milk1', 'Toned milk · 500 ml', 'Milk', '500 ml', 3200),
      product('water', 'w1', 'Water · 1 L', 'Water', '1 L', 2000),
      product('water', 'w5', 'Water · 5 L', 'Water', '5 L', 6000),
      product('tea', 'chai', 'Chai', 'Drinks', 'cup', 1500),
      product('press', 'paper', 'City Daily', 'Newspaper', 'copy', 600, 'daily', 1000),
      product('press', 'mag', 'Travel Monthly', 'Magazine', 'issue', 9000, 'monthly'),
      product('cart', 'pav', 'Vada pav', 'Snacks', 'piece', 2500),
      product('canteen', 'meal', 'Thali', 'Lunch', 'plate', 9000),
      product('general', 'soap', 'Soap', 'Household', 'bar', 4500),
    ]);
  await db.collection('subscriptions').insertOne({
    _id: 'sub1',
    shop: 'press',
    account: 'a-press',
    sku: 'paper',
    qty: 1,
    start,
    active: true,
  });
  const order = (s, id, d, sku, q = 1, t = 'credit') => sale(db, s, 'a-' + s, id, at(d), t, [[sku, q]]);
  await order('tea', 'prev', '2026-11-30', 'chai', 2);
  await order('tea', '1', '2026-12-01', 'chai', 4);
  await order('tea', '2', '2026-12-02', 'chai', 1, 'paid');
  await db.collection('entries').insertOne({
    _id: 'receipt',
    shop: 'tea',
    request: '3',
    account: 'a-tea',
    at: at('2026-12-03'),
    total: 3500,
    type: 'payment',
    items: [],
  });
  await order('press', '1', '2026-12-05', 'paper');
  await order('press', '2', '2026-12-06', 'paper');
  await order('press', '3', '2026-12-07', 'mag');
  await order('cart', '1', '2026-12-08', 'pav');
  for (const s of ['tea', 'press'])
    await db.collection('invoices').insertOne({
      ...(await statement(db, s, 'a-' + s, start, end)),
      _id: s + '-dec',
      number: 'DEC-001',
      issued: end,
    });
}
async function main() {
  assert(['demo', 'init', 'check'].includes(action));
  if (action !== 'init') assert(db.databaseName.endsWith('_demo'));
  if (action !== 'check') await init(db);
  if (action === 'demo') await demo();
  if (action === 'check') {
    const bills = await customerBills(db, 'buyer', start, end);
    assert.equal(bills.length, 2);
    for (const b of bills) {
      assert.equal(b.due, { tea: 5500, press: 10600 }[b.shop]);
      const inv = await db.collection('invoices').findOne({ shop: b.shop });
      assert.equal(inv.due, b.due);
    }
    assert.equal((await customerBills(db, 'owner-cart', start, end)).length, 0);
    const p = await db.collection('products').findOne({ _id: 'paper' });
    assert.equal(quote(p, at('2026-12-06')), 1000);
    assert.equal(quote(p, at('2026-12-05')), 600);
    await assert.rejects(sale(db, 'tea', 'a-tea', 'bad', start, 'credit', [['paper', 1]]), /Unknown product/);
    await assert.rejects(sale(db, 'tea', 'a-tea', '1', start, 'credit', [['chai', 1]]), { code: 11000 });
    const e = await db.collection('entries').findOne({ shop: 'tea', type: 'credit' });
    await assert.rejects(db.collection('entries').insertOne({ ...e, _id: 'bad', request: 'bad', total: 1 }), { code: 121 });
    console.log(
      'PASS: approved accounts only, rates, partial payment, carry-forward, invoices, isolation, duplicate and invalid entries. Due INR 161.',
    );
  }
  for (const name of Object.keys(defs)) console.log(db.databaseName, name, await db.collection(name).countDocuments());
}
main()
  .catch((e) => {
    console.error(e.message, e.errInfo || '');
    process.exitCode = 1;
  })
  .finally(() => client.close());
