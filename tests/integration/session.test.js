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
  const post = (op, data, token = '', expected = 200) => request(token, 'v1/auth/' + op, data, expected);
  const { token: key } = await request('', 'v1/customer', { name: 'Test', phone: '9123456799' }, 201);
  const { accessToken, refreshToken } = await post('login', { key });
  assert.equal((await request(accessToken, 'v1/session')).role, 'customer');
  const t = await post('refresh', { refreshToken });
  await post('refresh', { refreshToken }, '', 401);
  await post('logout', { refreshToken: t.refreshToken });
  await request(t.accessToken, 'v1/session', null, 401);
  const root = await post('login', { key: admin });
  const dir = await request(root.accessToken, 'v1/session?list=vendors&page=1&limit=10');
  assert.deepEqual(dir.results, []);
  await request(root.accessToken, 'v1/session?list=vendors&page=-1', null, 400);
  const customer = await post('login', { key });
  await request(customer.accessToken, 'v1/staff', { phone: '9000000001', name: 'Test' }, 403);
  console.log('PASS JWT rotation, replay, revocation, admin list and permissions');
  const nodemailer = require('nodemailer');
  let action;
  nodemailer.createTransport = () => ({
    sendMail: async (mail) => {
      action = mail.text.split('\n').pop();
    },
  });
  process.env.SMTP_URL = 'mock';
  process.env.MAIL_FROM = 'test@example.test';
  const email = 'test@example.test',
    password = 'Sample.pass.1';
  await post('link', { email }, customer.accessToken);
  await post('confirm', { code: action, password }, customer.accessToken);
  await post('confirm', { code: action, password }, customer.accessToken, 400);
  const account = await post('login', { email, password });
  await post('change', { current: password, password: 'Changed.pass.2' }, account.accessToken);
  await post('login', { email, password }, '', 401);
  await post('forgot', { email });
  await post('reset', { password, code: action });
  await post('login', { email, password });
  console.log('PASS email link, single-use confirmation, password change and reset using mock mail');
  const user = { name: 'Test', phone: '9123456799' };
  const code = (await request(key)).linkCode;
  const shop = await request(
    admin,
    'v1/register',
    {
      name: 'Milk',
      phone: '9123456700',
      months: 1,
      shop: 'Dairy',
      currency: 'INR',
      kind: 'milk',
    },
    201,
  );
  const vendor = (await request(shop.token, 'v1/claim', {})).token;
  await request(admin, 'v1/confirm', {
    id: shop.id,
    ref: 'SALE-001',
    amount: 5000,
    months: 1,
  });
  await request(vendor, 'v1/account', user);
  const id = (await request(vendor, 'v1/shop')).accounts[0]._id;
  await request(vendor, 'v1/approve', { id, code });
  const jwt = await post('login', { key: vendor });
  const socket = require('socket.io-client').io('http://127.0.0.1:' + server.address().port, {
    auth: { token: jwt.accessToken },
    transports: ['websocket'],
    reconnection: false,
  });
  try {
    const { once } = require('events');
    await once(socket, 'connect', { signal: AbortSignal.timeout(4000) });
    const message = once(socket, 'changed', {
      signal: AbortSignal.timeout(4000),
    });
    await request((await post('login', { key })).accessToken, 'v1/requirements', {
      action: 'away',
      start: '2028-01-01',
      end: '2028-01-03',
      revision: 0,
      account: id,
    });
    assert.deepEqual(await message, []);
    console.log('PASS authenticated vendor socket receives only a change signal');
  } finally {
    socket.disconnect();
  }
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
