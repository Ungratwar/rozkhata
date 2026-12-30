const assert = require('node:assert/strict'),
  { MongoClient } = require('mongodb'),
  { randomUUID } = require('node:crypto'),
  sharp = require('sharp');
const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017');
const db = client.db('rk_upi_test_' + randomUUID()),
  admin = randomUUID(),
  bank = randomUUID();
process.env.BANK_FEED_KEY = bank;
const now = new Date('2027-01-03T08:00:00Z');
const server = require('../../src/app')(
  db,
  admin,
  Object.fromEntries([1, 3, 6, 12].map((n) => [n, { amount: n * 9900 }])),
  () => now,
);
async function request(token, path = 'session', body, status = 200) {
  const r = await fetch('http://127.0.0.1:' + server.address().port + '/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(path === 'bank-credit' ? { 'x-bank-key': token } : { Authorization: 'Bearer ' + token }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json();
  assert.equal(r.status, status, path + ' ' + (d.error || r.status));
  return d;
}
async function image(ref) {
  const rows = ['Payment successful', 'INR 99.00', 'UTR ' + ref, 'demo@bank', '2027-01-03'];
  const svg =
    '<svg width="1250" height="640" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/>' +
    rows
      .map((t, i) => '<text x="60" y="' + (100 + i * 110) + '" font-size="64" font-family="DejaVu Sans">' + t + '</text>')
      .join('') +
    '</svg>';
  return 'data:image/png;base64,' + (await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64');
}
async function test() {
  await require('../../src/models/index').init(db);
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const upi = 'demo@bank',
    date = '2027-01-03',
    amount = 9900;
  await request(admin, 'upi-settings', { upi, name: 'RozKhata Test' });
  const rep = await request(admin, 'staff', { phone: '9000000021', name: 'Sales' }, 201);
  await request(rep.token, 'upi-settings', { upi, name: 'Unknown' }, 403);
  const form = {
    shop: 'Water',
    name: 'Demo',
    kind: 'water',
    phone: '9000000022',
    months: 1,
  };
  await request(rep.token, 'register', { ...form, kind: ['tea', 'water'] }, 400);
  const shop = await request(rep.token, 'register', form, 201);
  await request(admin, 'register', { ...form, kind: 'tea' }, 409);
  const key = (await request(shop.token, 'claim', {})).token;
  assert.equal((await request(key)).kind, 'water');
  assert.equal((await request(admin)).vendors[0].source, rep.id);
  const quote = await request(key, 'quote', { months: 1, checkout: true });
  assert.match(quote.qr, /^data:image\/png;base64/);
  assert.equal(new URL(quote.uri).searchParams.get('am'), '99.00');
  const ref = '123456789012',
    screenshot = await image(ref),
    proof = { upi, date, amount, ref, screenshot, months: 1 };
  await request(key, 'proof', { ...proof, amount: 1 }, 409);
  const p = await request(key, 'proof', proof, 201);
  const record = await db.collection('paymentProofs').findOne({ _id: p.id });
  assert.equal(p.matches, true, JSON.stringify(record.ocr) + ' ' + record.text);
  assert.equal(p.status, 'Pending');
  assert.equal((await request(key)).paymentOnly, true);
  await request(rep.token, 'proof-image', { id: p.id }, 403);
  assert.equal((await request(admin, 'proof-image', { id: p.id })).screenshot, screenshot);
  const c = { upi, date, amount, ref, shop: shop.id };
  await request(key, 'bank-credit', c, 401);
  await request(admin, 'proof-review', { ...c, id: p.id, verified: true, amount: 900 }, 409);
  assert.equal((await request(bank, 'bank-credit', c)).status, 'Activated');
  await request(bank, 'bank-credit', c);
  assert.equal((await request(key)).paymentOnly, false);
  assert.equal((await request(admin)).vendors[0].payments.length, 1);
  await request(key, 'proof', proof, 409);
  await request(key, 'product', { title: 'Spring', unit: 'cup', price: 2500 }, 400);
  await request(key, 'product', { title: 'Spring', unit: '1 L', price: 2500, kind: 'tea' }, 400);
  for (const unit of ['1 L', '5 L']) await request(key, 'product', { title: 'Water', unit, price: 2500 });
  assert.equal((await request(key, 'shop')).items.length, 2);
  console.log(
    'PASS real OCR, stored screenshot, admin-only proof access, bank match and idempotent activation, sales onboarding and water catalogue',
  );
  const press = await request('', 'join', { ...form, kind: 'press', phone: '9000000023' }, 201);
  const paper = (await request(press.token, 'claim', {})).token;
  const ref2 = '234567890123';
  await request(paper, 'proof', { ...proof, ref: ref2 }, 409);
  const pending = await request(paper, 'proof', { ...proof, ref: ref2, screenshot: await image('999987654321') }, 201);
  assert.equal(pending.matches, false);
  const c2 = { ...c, ref: ref2, shop: press.id };
  assert.equal((await request(bank, 'bank-credit', c2)).status, 'Pending');
  assert.equal(
    (
      await request(admin, 'proof-review', {
        ...c2,
        id: pending.id,
        verified: true,
      })
    ).status,
    'Activated',
  );
  await request(paper, 'product', {
    title: 'Times',
    category: 'Newspaper',
    frequency: 'daily',
    price: 500,
    week: [900, 0, 0, 0, 0, 0, 0],
  });
  assert.equal((await request(paper, 'shop')).items[0].current, 900);
  const tea = await request(admin, 'register', { ...form, kind: 'tea', phone: '9000000024' }, 201);
  const teaKey = (await request(tea.token, 'claim', {})).token;
  const ref3 = '345678901234';
  await request(bank, 'bank-credit', { ...c, ref: ref3, shop: tea.id });
  const done = await request(teaKey, 'proof', { ...proof, ref: ref3, screenshot: await image(ref3) }, 201);
  assert.equal(done.status, 'Activated');
  console.log(
    'PASS duplicate screenshot protection, OCR mismatch review, Sunday publication price and credit before screenshot',
  );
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
