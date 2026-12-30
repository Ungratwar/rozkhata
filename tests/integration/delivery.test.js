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
  now = new Date('2026-12-31T18:30:00Z');
  const user = { name: 'Customer', phone: '9000000003' };
  const b = (await request('', 'customer', user, 201)).token;
  await request(b, 'v1/inbox', undefined, 403);
  await request('', 'v1/inbox', undefined, 401);
  const other = (await request('', 'customer', { name: 'Other', phone: '9123456799' }, 201)).token;
  const code = (await request(b)).linkCode;
  let previous;
  for (const [i, kind] of ['milk', 'press', 'water', 'tea'].entries()) {
    const x = await request(
      admin,
      'register',
      {
        kind,
        name: 'Vendor',
        shop: kind,
        phone: '912345678' + i,
        months: 1,
        currency: 'INR',
      },
      201,
    );
    const v = (await request(x.token, 'claim', {})).token;
    await request(admin, 'confirm', {
      id: x.id,
      months: 1,
      amount: 5000,
      ref: 'PAYMENT-' + i,
    });
    await request(v, 'account', user);
    await request(v, 'product', {
      unit: '1 L',
      title: kind,
      price: 500,
      category: 'Newspaper',
      ...(kind === 'press' ? { frequency: 'daily', week: [900, 0, 0, 0, 0, 0, 0] } : {}),
    });
    const { accounts, items } = await request(v, 'shop'),
      account = accounts[0]._id,
      sku = items[0]._id;
    await request(v, 'approve', { id: account, code });
    const view = async () => (await request(b)).vendors.find((y) => y.delivery.account === account);
    const submit = async (action, fields = {}, status) =>
      request(
        b,
        'v1/requirements',
        {
          action,
          account,
          revision: (await view()).delivery.revision,
          ...fields,
        },
        status,
      );
    const inbox = async (day = '2027-01-01') => (await request(v, 'v1/inbox?day=' + day)).rows[0];
    const deliver = async (fields, status) =>
      request(
        v,
        'v1/delivery',
        {
          action: 'deliver',
          method: 'credit',
          account,
          revision: (await inbox()).revision,
          total: 500,
          date: '2027-01-01',
          ...fields,
        },
        status,
      );
    const address = 'Flat 306';
    if (previous) await request(previous, 'v1/delivery', { account, action: 'read', revision: 0 }, 403);
    previous = v;
    if (kind === 'tea') {
      const order = { address, items: [{ sku, qty: 2 }], total: 1000 };
      await submit('order', order, 403);
      await request(v, 'v1/delivery', { action: 'toggle', enabled: true });
      await submit('order', order);
      const r = await inbox(),
        id = r.orders[0].id;
      assert.equal((await view()).due, 0);
      await request(v, 'v1/delivery', {
        account,
        revision: r.revision,
        action: 'accept',
        id,
      });
      await deliver({ order: id, total: 1000, method: 'paid' });
      await deliver({ order: id, total: 1000 }, 409);
      assert.equal((await view()).received, 1000);
      await submit('order', order);
      await deliver({ order: (await inbox()).orders[0].id, total: 1000 });
      assert.equal((await view()).due, 1000);
      console.log('PASS tea opt-in, acceptance, paid, credit and replay');
      continue;
    }
    const regular = {
      sku,
      address,
      qty: 1,
      days: [0, 1, 2, 3, 4, 5, 6],
      month: '2027-01',
    };
    await request(other, 'v1/requirements', { action: 'plan', account, revision: 0, ...regular }, 403);
    await submit('plan', { ...regular, shop: 'forged' }, 400);
    await submit('plan', { ...regular, qty: 0 }, 400);
    await submit('plan', { ...regular, month: '2027-02' });
    await submit('plan', regular);
    assert.equal((await inbox('2027-02-28')).due.length, 1);
    const extra = { sku, address, qty: 2, date: '2027-01-01' };
    if (kind !== 'water') {
      await submit('extra', extra);
      const id = (await view()).delivery.extras[0].id;
      await submit('extra', { ...extra, date: '2027-02-28' });
      assert.equal((await inbox('2027-02-28')).due.length, 2);
      assert.equal((await inbox('2027-02-27')).due.length, 1);
      assert.equal((await inbox('2027-03-01')).due.length, 0);
      await submit('extra', { ...extra, date: '2027-02-29' }, 400);
      await submit('extra', { ...extra, id, qty: 3 });
      assert.equal((await inbox()).due.find((x) => x.extra).items[0].qty, 3);
      await submit('removeExtra', { id });
      await submit('extra', extra);
    } else await submit('extra', extra, 400);
    await submit('away', { start: extra.date, end: '2027-01-02' });
    assert.equal((await inbox()).due.length, 0);
    await submit('resume', { id: (await inbox()).away[0].id });
    const r = await inbox();
    assert.equal(r.due.length, kind === 'water' ? 1 : 2);
    assert.equal((await inbox('2027-01-02')).due.length, 1);
    assert.equal((await inbox('2027-01-02')).due[0].items[0].qty, 1);
    if (kind === 'press') assert.equal((await inbox('2027-01-03')).due[0].items[0].price, 900);
    await request(v, 'v1/delivery', {
      account,
      revision: r.revision,
      action: 'read',
    });
    assert.equal((await inbox()).read, r.revision);
    const plan = r.due[0].plan;
    await deliver({ plan, date: '2027-01-02' }, 400);
    const race = await Promise.allSettled([deliver({ plan }), deliver({ plan })]);
    assert.equal(race.filter((x) => x.status === 'fulfilled').length, 1);
    await deliver({ plan }, 409);
    if (kind !== 'water') await deliver({ plan: r.due[1].plan, method: 'paid', total: 1000 });
    assert.equal((await view()).due, 500);
    assert.equal((await view()).sales, kind === 'water' ? 500 : 1500);
    await submit('plan', { ...regular, id: plan, qty: 4 });
    assert.equal((await inbox()).due.length, 0);
    assert.equal((await inbox('2027-01-02')).due[0].items[0].qty, 4);
    console.log('PASS', kind, 'advance schedule, extras policy, pauses, notices, concurrent delivery, edits');
  }
}
test()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    server.close();
    await db.dropDatabase();
    await client.close();
  });
