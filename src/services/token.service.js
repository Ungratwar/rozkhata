'use strict';
const { randomBytes } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { digest, requireValue: check } = require('./billing.service');
const random = () => randomBytes(32).toString('hex');
const policy = require('../config/tokens');
module.exports = ({ secret, sessions, identity, disconnect }) => {
  const ok = { ok: true };
  const issue = (row, refresh) => ({
    accessToken: jwt.sign({ sid: row._id }, secret, {
      algorithm: 'HS256',
      expiresIn: policy.accessSeconds,
      audience: policy.audience,
      issuer: policy.issuer,
    }),
    refreshToken: refresh,
    expiresIn: policy.accessSeconds,
  });
  async function verify(token) {
    let payload;
    try {
      payload = jwt.verify(token, secret, {
        algorithms: ['HS256'],
        audience: policy.audience,
        issuer: policy.issuer,
      });
    } catch {
      check(false, 'Session expired', 401);
    }
    const row = await sessions.findOne({
      _id: payload.sid,
      expires: { $gt: new Date() },
    });
    check(row, 'Sign in again', 401);
    return { ...row, ...(await identity(row.owner)), exp: payload.exp };
  }
  async function refresh(d) {
    const next = random();
    const row = await sessions.findOneAndUpdate(
      { refresh: digest(d.refreshToken), expires: { $gt: new Date() } },
      { $set: { refresh: digest(next) } },
    );
    check(row, 'Sign in again', 401);
    await identity(row.owner);
    return issue(row, next);
  }
  async function logout(d) {
    const row = await sessions.findOneAndDelete({
      refresh: digest(d.refreshToken),
    });
    if (row) disconnect('session:' + row._id);
    return ok;
  }
  return { issue, verify, refresh, logout };
};
