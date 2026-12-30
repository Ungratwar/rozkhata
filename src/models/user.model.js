'use strict';
const { digest, requireValue: check } = require('../services/billing.service');
module.exports = (db, admin) => {
  const sessions = require('./token.model')(db),
    profiles = db.collection('emailProfiles'),
    codes = db.collection('emailActions');
  async function identity(tokenHash) {
    if (tokenHash === digest(admin)) return { role: 'admin', id: 'admin' };
    for (const [name, role, conditions] of [
      ['customerKeys', 'customer', {}],
      ['salesPeople', 'sales', { active: true }],
      ['vendorLicences', 'vendor', { claimed: true }],
    ]) {
      const user = await db.collection(name).findOne({ tokenHash, ...conditions }, { projection: { _id: 1 } });
      if (user) return { role, id: user._id };
    }
    check(false, 'Sign in again', 401);
  }
  return { sessions, profiles, codes, identity };
};
