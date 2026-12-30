const assert = require('node:assert/strict');
const { MongoClient } = require('mongodb');
const { randomUUID } = require('node:crypto');
const { init } = require('../../src/models/index');
const { plusMonths } = require('../../src/services/billing.service');
const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017');
const db = client.db('rk_test_' + randomUUID().replaceAll('-', ''));
const admin = randomUUID();
let now = new Date('2026-01-30T18:30:00.000Z');
const plans = {
  1: { amount: 5000 },
  3: { amount: 14000 },
  6: { amount: 26000 },
  12: { amount: 49000 },
};
const server = require('../../src/app')(db, admin, plans, () => now);
async function request(token, path = 'session', body, expected = 200) {
  const res = await fetch('http://127.0.0.1:' + server.address().port + '/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await res.json();
  assert.equal(res.status, expected, path + ' ' + (result.error || res.status));
  return result;
}
async function test() {
  await init(db);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(origin + '/admin')).status, 404);
  assert.equal((await fetch(origin + '/')).status, 404);
  const health = await fetch(origin + '/health', {
    headers: { Origin: 'http://127.0.0.1:8080' },
  });
  assert.equal(health.headers.get('access-control-allow-origin'), 'http://127.0.0.1:8080');
  assert.equal(
    (
      await fetch(origin + '/health', {
        headers: { Origin: 'https://example.invalid' },
      })
    ).status,
    403,
  );
  for (const [body, status] of [
    ['{', 400],
    ['[]', 400],
    [JSON.stringify({ v: 'x'.repeat(8500) }), 413],
  ]) {
    const r = await fetch(origin + '/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    assert.equal(r.status, status);
    assert.ok((await r.json()).error);
  }
  assert.equal((await fetch(origin + '/session')).status, 401);
  console.log('PASS API separation, CORS, headers, authentication and JSON limits');
  const rep = await request(admin, 'staff', { name: 'Field', phone: '9000000000' }, 201);
  const form = {
    name: 'Vendor',
    shop: 'Cafe',
    kind: 'tea',
    phone: '9000000001',
    months: 1,
    currency: 'INR',
    source: 'spoof',
  };
  const v = await request(rep.token, 'register', form, 201);
  const w = await request('', 'join', { ...form, shop: 'Market', phone: '+959123456789', currency: 'MMK' }, 201);
  const third = await request(admin, 'register', { ...form, phone: '9000000002', months: 6, currency: 'USD' }, 201);
  assert.deepEqual((await request(rep.token)).shops, ['Cafe']);
  assert.deepEqual((await request(admin)).vendors.map((a) => a.source).sort(), [rep.id, 'direct', 'admin'].sort());
  await request(rep.token, 'staff', {}, 403);
  await request(rep.token, 'confirm', {}, 403);
  const vendors = [];
  const user = { name: 'Customer', phone: '9000000003' };
  const buyer = await request('', 'customer', user, 201);
  const code = (await request(buyer.token)).linkCode;
  for (const [i, x] of [v, w].entries()) {
    const { token } = await request(x.token, 'claim', {});
    vendors.push(token);
    await request(x.token, 'claim', {}, 401);
    await request(token, 'shop', null, 402);
    const payment = { id: x.id, ref: 'PAYMENT-' + i, amount: 5000, months: 1 };
    await request(admin, 'confirm', payment);
    await request(admin, 'confirm', payment, 409);
    await request(token, 'account', user);
    await request(token, 'product', {
      title: 'Tea',
      category: 'Drink',
      unit: 'cup',
      price: i ? 250000 : 1500,
    });
    const { items, accounts } = await request(token, 'shop');
    const id = accounts[0]._id;
    await request(token, 'sale', {
      account: id,
      request: '1',
      sku: items[0]._id,
      type: 'credit',
      qty: 2,
    });
    assert.equal((await request(buyer.token)).vendors.length, i);
    await request(token, 'approve', { id, code: 'bad' }, 400);
    await request(token, 'approve', { id, code });
  }
  const summary = await request(buyer.token);
  assert.deepEqual(Object.fromEntries(summary.vendors.map((v) => [v.currency, v.due])), { INR: 3000, MMK: 500000 });
  await request(buyer.token, 'shop', null, 403);
  await request(
    vendors[0],
    'product',
    {
      id: (await request(vendors[1], 'shop')).items[0]._id,
      title: 'Bad',
      category: 'Bad',
      unit: 'cup',
      price: 1,
    },
    404,
  );
  await request(admin, 'staff-status', { id: rep.id, active: false });
  await request(rep.token, 'session', null, 401);
  await request(admin, 'confirm', { id: third.id, ref: 'PAYMENT-0', months: 1, amount: 5000 }, 409);
  for (const [n, ymd] of [
    [1, '2026-02-27'],
    [3, '2026-04-29'],
    [6, '2026-07-30'],
    [12, '2027-01-30'],
  ])
    assert.equal(plusMonths(now, n).toISOString(), ymd + 'T18:30:00.000Z');
  now = plusMonths(now, 1);
  assert.equal((await request(vendors[0])).status, 'grace');
  now = new Date(+now + 259200000 - 1);
  await request(vendors[0], 'shop');
  now = new Date(+now + 1);
  assert((await request(vendors[0])).paymentOnly);
  await request(vendors[0], 'shop', null, 402);
  await request(vendors[0], 'sale', {}, 402);
  await request(admin, 'confirm', {
    id: v.id,
    ref: 'RENEWAL',
    months: 3,
    amount: 14000,
  });
  assert.equal((await request(vendors[0])).status, 'active');
  await request(vendors[0], 'dashboard');
  const update = {
    currency: 'INR',
    version: 0,
    amounts: { 1: 7900, 3: 19900, 6: 39900, 12: 69900 },
  };
  await request(vendors[0], 'pricing', update, 404);
  await request(admin, 'pricing', { ...update, amounts: { 1: 0 } }, 400);
  await request(admin, 'pricing', update);
  await request(admin, 'pricing', update, 409);
  const session = await request(vendors[0]);
  assert.equal(session.plans[3].amount, 19900);
  await request(admin, 'confirm', { id: v.id, ref: 'PRICE-OLD', months: 3, amount: 14000 }, 400);
  await request(admin, 'confirm', {
    id: v.id,
    ref: 'PRICE-NEW',
    months: 3,
    amount: 19900,
  });
  const receipts = (await request(admin)).vendors.find((x) => x.id === v.id).payments;
  assert.deepEqual(
    receipts.map((x) => x.amount),
    [5000, 14000, 19900],
  );
  const offer = {
    code: 'SAVE10',
    type: 'percent',
    value: 1000,
    term: 0,
    start: '',
    end: '',
    enabled: true,
  };
  const offers = [
    offer,
    { ...offer, code: 'FLAT', type: 'flat', value: 2500, term: 12 },
    { ...offer, code: 'OLD', end: '2025-01-01' },
    { ...offer, code: 'REFERRAL', value: 1500 },
  ];
  await request(admin, 'pricing', { ...update, version: 1, offers });
  const ids = (await request(admin)).vendors;
  const referral = ids.find((s) => s.id === v.id).referral;
  const newVendor = (await request(third.token, 'claim', {})).token;
  const discount = await request(newVendor, 'quote', {
    months: 1,
    code: referral,
  });
  assert.equal(discount.amount, 6715);
  await request(newVendor, 'quote', { months: 1, code: ids.find((s) => s.id === third.id).referral }, 400);
  await request(admin, 'confirm', {
    id: third.id,
    ref: 'REFERRAL-01',
    months: 1,
    amount: 6715,
    code: referral,
  });
  await request(newVendor, 'quote', { months: 1, code: referral }, 400);
  await request(newVendor, 'quote', { months: 1, code: 'OLD' }, 400);
  await request(newVendor, 'quote', { months: 1, code: 'FLAT' }, 400);
  assert.equal((await request(newVendor, 'quote', { months: 12, code: 'FLAT' })).amount, 67400);
  await request(admin, 'confirm', { id: v.id, ref: 'PROMO-01', months: 1, amount: 1, code: 'SAVE10' }, 400);
  await request(admin, 'confirm', {
    id: v.id,
    ref: 'PROMO-01',
    months: 1,
    amount: 7110,
    code: 'save10',
  });
  await request(vendors[0], 'quote', { months: 1, code: 'SAVE10' }, 400);
  assert.equal((await request(admin)).vendors.find((s) => s.id === v.id).latest.discount, 790);
  console.log('PASS referral, self-referral, first purchase, expiry, flat and percent, forged amount, duplicate use');
  console.log('PASS pricing updates, access checks, stale prices, history');
  console.log('PASS roles, claims, attribution, customer linking, currencies, permissions, cycles, grace, lock, renewal');
}
test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    server.close();
    await db.dropDatabase();
    await client.close();
  });
