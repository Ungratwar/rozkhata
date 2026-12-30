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
const { createHmac } = require('node:crypto');
const app = require('../../src/app');
Object.assign(process.env, {
  NODE_ENV: 'production',
  FRONTEND_ORIGINS: 'https://example.test',
  JWT_SECRET: randomUUID(),
  BANK_WEBHOOK_SECRET: randomUUID(),
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
});
delete process.env.ALLOW_LEGACY_KEYS;
const server = app(db, admin, plans);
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
  const post = (op, data, token = '', expected = 200) => request(token, 'v1/auth/' + op, data, expected);
  const origin = 'http://127.0.0.1:' + server.address().port;
  await request(admin, 'v1/session', undefined, 401);
  const root = await post('login', { key: admin });
  const r = await fetch(origin + '/health');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(r.headers.get('content-security-policy').includes("frame-ancestors 'none'"));
  assert.equal(
    (
      await fetch(origin + '/health', {
        headers: { origin: 'https://untrusted.test' },
      })
    ).status,
    403,
  );
  const user = { name: 'Test', phone: '9876543210' };
  await request('', 'v1/customer', { ...user, role: 'admin' }, 400);
  await request('', 'v1/customer', { ...user, name: { $ne: null } }, 400);
  const sales = await request(root.accessToken, 'v1/staff', user, 201);
  const rep = await post('login', { key: sales.token });
  await request(rep.accessToken, 'v1/upi-settings', { upi: 'test@bank', name: 'Other' }, 403);
  const shop = await request(
    rep.accessToken,
    'v1/register',
    { ...user, phone: '9876543211', kind: 'tea', months: 1, shop: 'Tea' },
    201,
  );
  const key = (await request(shop.token, 'v1/claim', {})).token;
  const v = await post('login', { key });
  await request(v.accessToken, 'v1/product', {}, 402);
  await request(root.accessToken, 'v1/staff-status', {
    id: sales.id,
    active: false,
  });
  await request(root.accessToken, 'v1/staff-status', {
    id: sales.id,
    active: true,
  });
  await post('refresh', { refreshToken: rep.refreshToken }, '', 401);
  await request(rep.accessToken, 'v1/session', undefined, 401);
  console.log(
    'PASS production JWT-only protected endpoints, CORS, headers, field restrictions, revoked staff sessions and subscription lock',
  );
  const body = JSON.stringify({
    upi: 'test@bank',
    date: new Date().toISOString().slice(0, 10),
    amount: 5000,
    ref: '111122223333',
    shop: shop.id,
  });
  const send = async (seconds, raw = body) => {
    const signature = createHmac('sha256', process.env.BANK_WEBHOOK_SECRET)
      .update(seconds + '.' + body)
      .digest('hex');
    return (
      await fetch(origin + '/bank-credit', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-bank-timestamp': String(seconds),
          'x-bank-signature': signature,
        },
        body: raw,
      })
    ).status;
  };
  const time = Math.floor(Date.now() / 1000);
  assert.equal(await send(time - 600), 401);
  assert.equal(await send(time, body + ' '), 401);
  assert.equal(await send(time), 200);
  assert.equal(await send(time), 200);
  assert.equal(await db.collection('upiCredits').countDocuments(), 1);
  const events = await db.collection('auditEvents').find().toArray();
  assert.ok(events.some((x) => x.role === 'sales' && x.status === 403));
  assert.ok(events.some((x) => x.role === 'connector' && x.status === 200));
  for (const secret of [
    admin,
    root.accessToken,
    root.refreshToken,
    process.env.BANK_WEBHOOK_SECRET,
    user.phone,
    key,
    '111122223333',
  ])
    assert.ok(!JSON.stringify(events).includes(secret));
  console.log(
    'PASS timestamped webhook, body integrity, duplicate bank credit handling, audit metadata and secret exclusion',
  );
}
test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    server.io.close();
    await db.dropDatabase();
    await client.close();
  });
