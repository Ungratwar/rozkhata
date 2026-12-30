'use strict';
const { randomUUID } = require('node:crypto');
const { requireValue: check, access } = require('./billing.service');
const { quote } = require('./ledger.service');
const { enabled, fresh, save, getAccount, menu } = require('../models/delivery.model');
const recurring = ['milk', 'press', 'water'];
const localDay = (now) => new Date(+now + 19800000).toISOString().slice(0, 10);
const iso = (v) =>
  typeof v === 'string' &&
  /^20\d\d-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().startsWith(v);
const active = (p, day) => p.start <= day && p.end >= day && p.days.includes(new Date(day).getUTCDay());
const paused = (doc, day) => doc.away.some((x) => x.start <= day && day <= x.end);
const sum = (items) => items.reduce((s, x) => s + x.qty * x.price, 0);
function change(doc, now, text, customer = true) {
  doc.revision++;
  if (customer) doc.events.push({ seq: doc.revision, at: now, text });
}
function clean(v, max = 180) {
  check(typeof v === 'string' && v.trim() && v.length <= max, 'Check delivery details');
  return v.trim();
}
function qty(n) {
  check(Number.isInteger(n) && n >= 1 && n <= 10000, 'Choose a whole quantity from 1 to 10000');
  return n;
}
function item(p, n, at) {
  check(p && p.active, 'Item is no longer available');
  return { sku: p._id, title: p.title, qty: qty(n), price: quote(p, at) };
}
const totalOK = (items) => check(sum(items) > 0 && sum(items) <= 1e12, 'Check item total');
const lineText = (items) => items.map((x) => x.title + ' × ' + x.qty).join(', ');
const checkVersion = (doc, data) => check(data.revision === doc.revision, 'Updates received. Refresh and try again.', 409);
const until = (month) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10);
async function customerView(db, a, kind, lic, now) {
  const doc =
    (await db.collection('deliveryAccounts').findOne({ _id: a.account, shop: a.shop })) || fresh(a.shop, a.account);
  const available = !access(lic, now).paymentOnly,
    monthly = recurring.includes(kind);
  const tea = kind === 'tea' && (await enabled(db, a.shop));
  const products = available && (monthly || tea) ? await menu(db, a.shop) : [];
  return {
    kind,
    account: a.account,
    today: localDay(now),
    available,
    monthly,
    tea,
    revision: doc.revision,
    extras: doc.extras.map((x) => ({
      ...x,
      delivered: doc.drops.some((d) => d.plan === x.id),
    })),
    plans: doc.plans,
    away: doc.away,
    orders: doc.orders,
    items: products.map((p) => ({ ...p, current: quote(p, now) })),
  };
}
async function customer(db, buyer, data, now) {
  const { a, doc } = await getAccount(db, data.account, {
    customer: buyer._id,
  });
  const shop = a.shop,
    today = localDay(now),
    { kind } = await db.collection('shops').findOne({ _id: shop });
  const lic = await db.collection('vendorLicences').findOne({ _id: shop });
  const op = data.action;
  checkVersion(doc, data);
  if (!['away', 'resume', 'remove', 'cancel', 'removeExtra'].includes(op))
    check(!access(lic, now).paymentOnly, 'Vendor unavailable', 403);
  let msg;
  if (op === 'away') {
    const { start, end } = data;
    check(iso(start) && iso(end) && start >= today && end >= start, 'Check absence dates');
    check(!doc.away.some((r) => r.start <= end && r.end >= start), 'Dates overlap an existing pause');
    doc.away.push({ id: randomUUID(), start, end });
    msg = 'Away · ' + start + ' – ' + end;
  } else if (op === 'resume') {
    const r = doc.away.find((x) => x.id === data.id && x.end >= today);
    check(r, 'Pause not found');
    msg = 'Resumed · ' + r.start + ' – ' + r.end;
    if (r.start < today) r.end = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
    else doc.away = doc.away.filter((x) => x !== r);
  } else if (op === 'extra' || op === 'removeExtra') {
    check(['milk', 'press'].includes(kind), 'One-day extras are for milk and publications');
    const old = doc.extras.find((x) => x.id === data.id);
    if (data.id || op === 'removeExtra')
      check(old && old.date >= today && !doc.drops.some((x) => x.plan === old.id), 'Extra unavailable', 409);
    if (old) doc.extras = doc.extras.filter((x) => x !== old);
    if (op === 'removeExtra') msg = 'Extra cancelled · ' + old.date + ' · ' + old.title + ' × ' + old.qty;
    else {
      check(iso(data.date) && data.date >= today, 'Select today or a future date');
      check(!paused(doc, data.date), 'Resume deliveries before adding an extra on an away date');
      const p = await db.collection('products').findOne({ _id: clean(data.sku), shop, active: true });
      check(p, 'Choose an available product');
      check(
        !doc.extras.some((x) => x.sku === p._id && x.date === data.date && !doc.drops.some((d) => d.plan === x.id)),
        'Edit the existing extra for that date',
      );
      const extra = {
        id: old?.id || randomUUID(),
        date: data.date,
        qty: qty(data.qty),
        address: clean(data.address),
        sku: p._id,
        title: p.title,
      };
      totalOK([item(p, extra.qty, new Date(extra.date + 'T12:00:00+05:30'))]);
      doc.extras.push(extra);
      msg =
        (old ? 'Extra changed from ' + old.date + ' · ' + old.title + ' × ' + old.qty + ' to ' : 'One-day extra · ') +
        extra.date +
        ' · ' +
        extra.title +
        ' × ' +
        extra.qty +
        ' · ' +
        extra.address;
    }
  } else if (op === 'plan' || op === 'remove') {
    check(recurring.includes(kind), 'Monthly deliveries are unavailable');
    const old = doc.plans.find((p) => p.id === data.id && !p.archived);
    if (data.id || op === 'remove') check(old && old.end >= today, 'Plan unavailable');
    if (old) {
      doc.plans = doc.plans.filter((x) => x !== old);
      const delivered = doc.drops.some((d) => d.plan === old.id && d.date === today);
      if (old.start < today || delivered)
        doc.plans.push({
          ...old,
          end: delivered ? today : new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10),
          archived: true,
        });
    }
    if (op === 'remove') msg = 'Stopped · ' + old.title + ' · ' + old.month;
    else {
      const { month, days } = data;
      check(
        typeof month === 'string' && iso(month + '-01') && month >= today.slice(0, 7) && (!old || month === old.month),
        'Choose the current month or a future month',
      );
      check(
        Array.isArray(days) &&
          days.length > 0 &&
          days.length <= 7 &&
          days.every((n) => Number.isInteger(n) && n >= 0 && n < 7) &&
          new Set(days).size === days.length,
        'Select delivery weekdays',
      );
      const p = await db.collection('products').findOne({ _id: clean(data.sku), shop, active: true });
      check(p, 'Select a product from this vendor');
      check(
        !doc.plans.some((x) => !x.archived && x.month === month && x.sku === p._id && x.end >= today),
        'Edit the existing requirement for this product',
      );
      const locked = doc.drops.some(
        (x) => x.date === today && x.plan && doc.plans.some((y) => y.id === x.plan && (y.sku === p._id || y.id === old?.id)),
      );
      const begin = locked ? new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10) : today;
      const plan = {
        id: randomUUID(),
        archived: false,
        sku: p._id,
        title: p.title,
        month,
        qty: qty(data.qty),
        days,
        start: month === today.slice(0, 7) ? begin : month + '-01',
        end: until(month),
        address: clean(data.address),
      };
      check(
        Array.from({ length: 7 }, (_, i) => new Date(Date.parse(plan.start) + i * 86400000).toISOString().slice(0, 10)).some(
          (day) => active(plan, day),
        ),
        'No remaining delivery days this month',
      );
      totalOK([item(p, plan.qty, now)]);
      doc.plans.push(plan);
      msg =
        (old ? 'Changed ' + old.title + ' × ' + old.qty + ' to ' : 'New requirement · ') +
        plan.title +
        ' × ' +
        plan.qty +
        ' · ' +
        month +
        ' · ' +
        days.map((i) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i]).join(', ') +
        ' · ' +
        plan.address;
    }
  } else if (op === 'order') {
    check(kind === 'tea' && (await enabled(db, shop)), 'Tea delivery is off', 403);
    check(!paused(doc, today), 'Resume deliveries before ordering');
    check(Array.isArray(data.items) && data.items.length > 0 && data.items.length <= 40, 'Choose at least one item');
    const products = await menu(db, shop);
    const items = data.items.map((x) =>
      item(
        products.find((p) => p._id === x?.sku),
        x?.qty,
        now,
      ),
    );
    check(new Set(items.map((x) => x.sku)).size === items.length, 'Duplicate menu item');
    totalOK(items);
    check(sum(items) === data.total, 'Menu price changed. Refresh the menu.', 409);
    const order = {
      id: randomUUID(),
      at: now,
      address: clean(data.address),
      items,
      status: 'New',
      method: '',
    };
    doc.orders.push(order);
    msg = 'Tea order · ' + lineText(items) + ' · ' + order.address;
  } else if (op === 'cancel') {
    const x = doc.orders.find((x) => x.id === data.id && x.status === 'New');
    check(x, 'Only new orders can be cancelled');
    x.status = 'Cancelled';
    msg = 'Cancelled · ' + lineText(x.items);
  } else check(false, 'Unknown action');
  change(doc, now, msg);
  await save(db, doc);
  return { ok: true };
}
// A delivery is claimed by revision before writing its sale. A fixed request key
// allows safe recovery after interruption without a MongoDB replica set.
async function post(db, doc) {
  for (const x of doc.drops.filter((x) => !x.posted)) {
    const request = 'delivery:' + x.id;
    const entry = {
      _id: JSON.stringify([doc.shop, request]),
      request,
      shop: doc.shop,
      account: doc._id,
      at: x.at,
      type: x.method,
      items: x.items,
      total: sum(x.items),
    };
    await db
      .collection('entries')
      .updateOne({ _id: entry._id, shop: doc.shop, account: doc._id, request }, { $setOnInsert: entry }, { upsert: true });
    await db
      .collection('deliveryAccounts')
      .updateOne({ _id: doc._id, 'drops.id': x.id }, { $set: { 'drops.$.posted': true } });
    x.posted = true;
  }
}
function scheduled(doc, products, date) {
  if (paused(doc, date)) return [];
  return [...doc.plans.filter((p) => active(p, date)), ...doc.extras.filter((p) => p.date === date)]
    .filter((p) => !doc.drops.some((d) => d.plan === p.id && d.date === date))
    .map((p) => {
      const prod = products.find((i) => i._id === p.sku);
      return prod
        ? {
            plan: p.id,
            extra: !!p.date,
            address: p.address,
            items: [item(prod, p.qty, new Date(date + 'T12:00:00+05:30'))],
          }
        : null;
    })
    .filter(Boolean);
}
async function vendor(db, s, data, now) {
  const shop = s._id,
    today = localDay(now);
  if (data.action === 'toggle') {
    check(s.kind === 'tea' && typeof data.enabled === 'boolean', 'Tea vendor required');
    await db
      .collection('deliverySettings')
      .updateOne({ _id: shop }, { $set: { enabled: data.enabled, updated: now } }, { upsert: true });
    return { ok: true };
  }
  const { doc } = await getAccount(db, data.account, { shop });
  await post(db, doc);
  checkVersion(doc, data);
  if (data.action === 'read') doc.read = doc.revision;
  else if (['accept', 'decline'].includes(data.action)) {
    const x = doc.orders.find((x) => x.id === data.id);
    check(x && (x.status === 'New' || (x.status === 'Accepted' && data.action === 'decline')), 'Order unavailable');
    x.status = data.action === 'accept' ? 'Accepted' : 'Declined';
  } else if (data.action === 'deliver') {
    const { method, date } = data;
    check(['paid', 'credit'].includes(method), 'Choose cash or credit');
    check(iso(date) && date <= today && !paused(doc, date), 'Cannot deliver on an away or future date');
    let items,
      plan = '',
      order = '';
    if (data.order) {
      const x = doc.orders.find((x) => x.id === data.order && ['New', 'Accepted'].includes(x.status));
      check(x && date === today, 'Order already handled or stale', 409);
      items = x.items;
      order = x.id;
      x.status = 'Delivered';
      x.method = method;
    } else {
      const x = scheduled(doc, await menu(db, shop), date).find((x) => x.plan === data.plan);
      check(x, 'Delivery unavailable or already recorded', 409);
      items = x.items;
      plan = x.plan;
    }
    totalOK(items);
    check(sum(items) === data.total, 'Delivery price changed. Refresh before recording.', 409);
    doc.drops.push({
      id: randomUUID(),
      plan,
      order,
      date,
      at: date === today ? now : new Date(date + 'T12:00:00+05:30'),
      items,
      method,
      posted: false,
    });
  } else check(false, 'Unknown action');
  change(doc, now, '', false);
  await save(db, doc);
  await post(db, doc);
  return { ok: true };
}
async function inbox(db, s, when, now) {
  const today = localDay(now),
    date = when || today,
    shop = s._id;
  check(iso(date), 'Invalid date');
  const docs = await db.collection('deliveryAccounts').find({ shop }).toArray();
  const accounts = await db.collection('accounts').find({ shop, status: 'approved' }).toArray();
  const products = await menu(db, shop),
    rows = [];
  for (const doc of docs) {
    const a = accounts.find((a) => a._id === doc._id);
    if (!a) continue;
    await post(db, doc);
    const plans = doc.plans.filter((p) => p.month === date.slice(0, 7));
    rows.push({
      account: a._id,
      name: a.name,
      phone: a.phone,
      revision: doc.revision,
      read: doc.read,
      events: doc.events,
      plans,
      extras: doc.extras
        .filter((x) => x.date.slice(0, 7) === date.slice(0, 7))
        .map((x) => ({
          ...x,
          delivered: doc.drops.some((d) => d.plan === x.id),
        })),
      away: doc.away.filter((x) => x.end >= date || x.end >= today),
      paused: paused(doc, date),
      awayToday: paused(doc, today),
      orders: doc.orders.filter((x) => ['New', 'Accepted'].includes(x.status)),
      due: scheduled(doc, products, date),
      done: doc.drops.filter((x) => x.date === date),
    });
  }
  return { kind: s.kind, enabled: await enabled(db, shop), today, date, rows };
}
module.exports = { customer, customerView, vendor, inbox };
