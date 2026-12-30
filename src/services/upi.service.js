'use strict';
const { randomUUID } = require('node:crypto');
const { scan, parse } = require('./ocr.service');
const QR = require('qrcode');
const { requireValue: check, confirmPayment } = require('./billing.service');
const payee = (v) => {
  check(typeof v === 'string' && /^[a-z0-9._-]{2,100}@[a-z0-9.-]{2,50}$/i.test(v.trim()), 'Check UPI ID');
  return v.trim().toLowerCase();
};
const ref = (v) => {
  check(typeof v === 'string' && /^\d{12}$/.test(v.trim()), 'Use the 12-digit UPI reference (UTR)');
  return v.trim();
};
function date(v) {
  check(
    typeof v === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString().startsWith(v),
    'Invalid payment date',
  );
  return v;
}
const day = (now) => new Date(+now + 19800000).toISOString().slice(0, 10);
async function configure(db, data, now) {
  const address = payee(data.upi);
  check(
    typeof data.name === 'string' && data.name.trim().length > 0 && data.name.length <= 70,
    'Enter the bank account name',
  );
  const settings = {
    _id: 'INR',
    upi: address,
    name: data.name.trim(),
    updated: now,
  };
  await db.collection('upiSettings').replaceOne({ _id: 'INR' }, settings, { upsert: true });
  return settings;
}
async function checkout(db, lic, quote, months) {
  const settings = await db.collection('upiSettings').findOne({ _id: 'INR' });
  check(settings, 'Super Admin has not yet configured UPI');
  const { upi, name } = settings;
  const params = new URLSearchParams({
    pa: upi,
    pn: name,
    am: (quote.amount / 100).toFixed(2),
    cu: 'INR',
    tn: 'RozKhata ' + lic._id,
  });
  const uri = 'upi://pay?' + params.toString().replaceAll('+', '%20');
  return {
    ...quote,
    shop: lic._id,
    months,
    upi,
    name,
    uri,
    qr: await QR.toDataURL(uri, { width: 360, margin: 3 }),
  };
}
async function reconcile(db, p, now) {
  const proofs = db.collection('paymentProofs'),
    licences = db.collection('vendorLicences');
  if (!['Pending', 'Activating'].includes(p.status)) return p.status;
  const setStatus = async (status) => {
    await proofs.updateOne({ _id: p._id, status: 'Activating' }, { $set: { status, updated: now } });
    return status;
  };
  const credit = await db.collection('upiCredits').findOne({
    _id: p.ref,
    shop: p.shop,
    amount: p.amount,
    upi: p.upi,
    date: p.date,
  });
  if (!credit) return 'Pending';
  if (credit.source === 'feed' && !p.matches) return 'Pending';
  const claim = await proofs.findOneAndUpdate(
    { _id: p._id, status: { $in: ['Pending', 'Activating'] } },
    { $set: { status: 'Activating', updated: now } },
  );
  if (!claim) return (await proofs.findOne({ _id: p._id })).status;
  const lic = await licences.findOne({ _id: p.shop });
  const previous = lic?.payments.find((x) => x.ref === p.ref);
  if (previous) return setStatus(previous.amount === p.amount && previous.months === p.months ? 'Activated' : 'Conflict');
  if (!lic || lic.payments.length !== p.priorCount) return setStatus('Conflict');
  try {
    await confirmPayment(
      db,
      { id: p.shop, amount: p.amount, ref: p.ref, months: p.months },
      now,
      { base: p.base, discount: p.discount, amount: p.amount, code: p.code },
      'INR',
      lic,
    );
  } catch (e) {
    if (e.status === 409 || e.code === 11000) {
      const existing = await licences.findOne({
        _id: p.shop,
        'payments.ref': p.ref,
      });
      return setStatus(existing ? 'Activated' : 'Conflict');
    }
    throw e;
  }
  return setStatus('Activated');
}
async function submit(db, lic, data, quote, now) {
  const { upi } = await checkout(db, lic, quote, data.months);
  check(
    upi === data.upi && quote.amount === data.amount,
    'Price or recipient changed. Request a fresh quote before paying.',
    409,
  );
  const reference = ref(data.ref),
    paid = date(data.date);
  check(paid <= day(now) && paid >= day(lic.registered), 'Check transaction date');
  const proofs = db.collection('paymentProofs');
  check(!(await db.collection('vendorLicences').findOne({ 'payments.ref': reference })), 'Reference already paid', 409);
  const image = await scan(data.screenshot),
    o = image.ocr;
  const matches = !!(
    o.success &&
    o.ref === reference &&
    o.amount === quote.amount &&
    o.addresses.includes(upi) &&
    (!o.date || o.date === paid)
  );
  check(
    !(await proofs.findOne({ hash: image.hash, shop: { $ne: lic._id } })),
    'This screenshot belongs to another submission',
    409,
  );
  const p = {
    _id: randomUUID(),
    shop: lic._id,
    priorCount: lic.payments.length,
    months: data.months,
    ...quote,
    ...image,
    matches,
    upi,
    ref: reference,
    date: paid,
    created: now,
    updated: now,
    status: 'Pending',
    reason: '',
  };
  await proofs.insertOne(p);
  return {
    id: p._id,
    status: await reconcile(db, p, now),
    matches,
    scanStatus: image.scanStatus,
  };
}
async function credit(db, data, now, source) {
  check(typeof data.shop === 'string' && Number.isSafeInteger(data.amount) && data.amount > 0, 'Invalid shop or amount');
  const c = {
    _id: ref(data.ref),
    shop: data.shop,
    amount: data.amount,
    upi: payee(data.upi),
    date: date(data.date),
    source,
    created: now,
  };
  check(
    c.date <= day(now) && (await db.collection('vendorLicences').findOne({ _id: c.shop })),
    'Check vendor and bank date',
  );
  const proofs = db.collection('paymentProofs');
  const query = {
    shop: c.shop,
    ref: c._id,
    date: c.date,
    upi: c.upi,
    amount: c.amount,
  };
  if (source === 'admin')
    check(
      typeof data.id === 'string' &&
        data.verified === true &&
        (await proofs.findOne({ ...query, _id: data.id, status: 'Pending' })),
      'Bank credit must match the pending proof',
      409,
    );
  const credits = db.collection('upiCredits');
  await credits.updateOne(
    { _id: c._id, shop: c.shop, amount: c.amount, upi: c.upi, date: c.date },
    source === 'admin' ? { $setOnInsert: { created: now }, $set: { source } } : { $setOnInsert: { created: now, source } },
    { upsert: true },
  );
  const p = await proofs.findOne({
    ...query,
    status: { $in: ['Pending', 'Activating', 'Activated'] },
  });
  return { status: p ? await reconcile(db, p, now) : 'Waiting for proof' };
}
const feed = (db, data, now) => credit(db, data, now, 'feed');
async function review(db, data, now) {
  if (data.reject) {
    check(
      typeof data.id === 'string' && typeof data.reason === 'string' && data.reason.trim() && data.reason.length < 200,
      'Enter a reason',
    );
    const r = await db.collection('paymentProofs').updateOne(
      { _id: data.id, status: 'Pending' },
      {
        $set: {
          status: 'Rejected',
          reason: data.reason.trim(),
          updated: now,
        },
      },
    );
    check(r.modifiedCount, 'Proof already processed', 409);
    return { status: 'Rejected' };
  }
  return credit(db, data, now, 'admin');
}
async function list(db, shop, now) {
  const proofs = db.collection('paymentProofs');
  const q = shop ? { shop } : {};
  const project = { projection: { screenshot: 0, hash: 0 } };
  const rows = shop
    ? await proofs.find(q, project).sort({ created: -1 }).limit(10).toArray()
    : [
        ...(await proofs
          .find({ status: { $in: ['Pending', 'Activating'] } }, project)
          .sort({ created: -1 })
          .toArray()),
        ...(await proofs
          .find({ status: { $nin: ['Pending', 'Activating'] } }, project)
          .sort({ updated: -1 })
          .limit(100)
          .toArray()),
      ];
  for (const p of rows) if (p.status === 'Activating') p.status = await reconcile(db, p, now);
  return rows;
}
module.exports = { configure, checkout, submit, feed, review, list, parse };
