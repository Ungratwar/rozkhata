'use strict';
const { randomUUID, randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { digest, requireValue: check } = require('./billing.service');
const random = () => randomBytes(32).toString('hex');
module.exports = (db, admin, disconnect = () => {}) => {
  const secret = process.env.JWT_SECRET || random();
  check(secret.length >= 32 && secret !== admin, 'Use a separate JWT secret');
  const { sessions, profiles, codes, identity } = require('../models/user.model')(db, admin);
  const ok = { ok: true };
  const { issue, verify, refresh, logout } = require('./token.service')({ secret, sessions, identity, disconnect });
  const { mail, consume } = require('./email.service')({ profiles, codes, sessions, disconnect });
  // async function login(d) {
  //   let owner;
  //   if (d.key) owner = digest(d.key);
  //   else {
  //     const p = await profiles.findOne({ email: d.email });
  //     check(
  //       await bcrypt.compare(d.password, p?.password || '$2b$12$.....................................................'),
  //       'Check sign-in details',
  //       401,
  //     );
  //     check(p, 'Check sign-in details', 401);
  //     owner = p._id;
  //   }
  //   await identity(owner);
  //   const refresh = random(),
  //     row = {
  //       _id: randomUUID(),
  //       owner,
  //       refresh: digest(refresh),
  //       expires: new Date(Date.now() + require('../config/tokens').sessionMs),
  //     };
  //   await sessions.insertOne(row);
  //   return issue(row, refresh);
  // }
 async function login(d) {
  //console.log('LOGIN TYPE:', d.key ? 'ADMIN KEY' : 'EMAIL');

  let owner;

  if (d.key) {
    owner = digest(d.key);

    // console.log('ADMIN KEY HASH MATCH:', owner === digest(admin));
    // console.log('ADMIN CONFIG EXISTS:', Boolean(admin));
  } else {
    const p = await profiles.findOne({ email: d.email });

    check(
      await bcrypt.compare(
        d.password,
        p?.password || '$2b$12$.....................................................',
      ),
      'Check sign-in details',
      401,
    );

    check(p, 'Check sign-in details', 401);
    owner = p._id;
  }

  // console.log('IDENTITY CHECK STARTED');

  await identity(owner);

  // console.log('IDENTITY CHECK PASSED');

  const refresh = random();
  const row = {
    _id: randomUUID(),
    owner,
    refresh: digest(refresh),
    expires: new Date(
      Date.now() + require('../config/tokens').sessionMs,
    ),
  };

  await sessions.insertOne(row);

  return issue(row, refresh);
}
  async function change(d, actor) {
    const p = await profiles.findOne({ _id: actor.owner });
    check(p && (await bcrypt.compare(d.current, p.password)), 'Check current password');
    const r = await profiles.updateOne(
      { _id: p._id, password: p.password },
      { $set: { password: await bcrypt.hash(d.password, 12) } },
    );
    check(r.matchedCount, 'Sign in again', 401);
    await codes.deleteMany({ owner: p._id });
    await sessions.deleteMany({ owner: p._id });
    disconnect('owner:' + p._id);
    return ok;
  }
  return {
    login,
    refresh,
    verify,
    logout,
    link: mail,
    forgot: mail,
    confirm: consume,
    reset: consume,
    change,
  };
};
