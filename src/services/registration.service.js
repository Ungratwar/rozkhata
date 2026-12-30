'use strict';
const { person, secret } = require('../utils/person');
const { digest, requireValue: check, register, provision } = require('./billing.service');
const { randomBytes, randomUUID } = require('node:crypto');
async function claim(db, key) {
  const token = secret();
  const result = await db
    .collection('vendorLicences')
    .updateOne({ tokenHash: digest(key), claimed: false }, { $set: { claimed: true, tokenHash: digest(token) } });
  check(result.modifiedCount, 'Activation code invalid or already used', 401);
  return { token };
}
async function createStaff(db, data, created) {
  const token = secret(),
    id = 'SAL-' + randomBytes(6).toString('hex').toUpperCase();
  await db.collection('salesPeople').insertOne({
    _id: id,
    ...person(data),
    created,
    active: true,
    tokenHash: digest(token),
  });
  return { id, token };
}
async function customer(db, data) {
  const token = secret(),
    id = randomUUID(),
    linkCode = randomBytes(8).toString('hex').toUpperCase();
  await db.collection('users').insertOne({ _id: id, ...person(data) });
  try {
    await db.collection('customerKeys').insertOne({ _id: id, tokenHash: digest(token), linkCode });
  } catch (e) {
    await db.collection('users').deleteOne({ _id: id });
    throw e;
  }
  return { token };
}

module.exports = {
  claim,
  customer,
  join: ({ db, data, now }) => register(db, data, now, 'direct'),
  register: ({ db, data, now, principal }) => register(db, data, now, principal.id),
  provision: ({ db, data, now }) => provision(db, data.id, data.months, now, 'admin'),
  staff: ({ db, data, now }) => createStaff(db, data, now),
  async status({ db, data, disconnect }) {
    check(typeof data.id === 'string' && typeof data.active === 'boolean', 'Check staff details');
    const result = await db.collection('salesPeople').updateOne({ _id: data.id }, { $set: { active: data.active } });
    check(result.matchedCount, 'Unknown sales ID', 404);
    if (!data.active) {
      const rep = await db.collection('salesPeople').findOne({ _id: data.id });
      await db.collection('authSessions').deleteMany({ owner: rep.tokenHash });
      await db.collection('emailActions').deleteMany({ owner: rep.tokenHash });
      disconnect('owner:' + rep.tokenHash);
    }
    return { ok: true };
  },
};
