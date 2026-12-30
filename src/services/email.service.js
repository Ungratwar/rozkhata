'use strict';
const { randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { digest, requireValue: check } = require('./billing.service');
const random = () => randomBytes(32).toString('hex');
module.exports = ({ profiles, codes, sessions, disconnect }) => {
  const ok = { ok: true };
  async function mail(d, actor) {
    check(process.env.SMTP_URL && process.env.MAIL_FROM, 'Email delivery is not configured', 503);
    const type = actor ? 'verify' : 'reset';
    const owner = actor?.owner || (await profiles.findOne({ email: d.email }))?._id;
    if (!owner) return ok;
    if (actor) check(!(await profiles.findOne({ _id: owner })), 'Email already enabled', 409);
    const code = random();
    await codes.replaceOne(
      { owner, type },
      {
        _id: owner + '-' + type,
        owner,
        type,
        email: d.email,
        hash: digest(code),
        expires: new Date(Date.now() + require('../config/tokens').codeMs),
      },
      { upsert: true },
    );
    const send = () =>
      require('nodemailer')
        .createTransport(process.env.SMTP_URL)
        .sendMail({
          from: process.env.MAIL_FROM,
          to: d.email,
          subject: 'RozKhata ' + (actor ? 'email verification' : 'password reset'),
          text:
            'Enter this private link token in RozKhata within 15 minutes. Ignore this message if you did not request it.\n' +
            code,
        });
    if (actor) await send();
    else send().catch(() => console.warn('Reset email unavailable'));
    return ok;
  }
  async function consume(d, actor) {
    const type = actor ? 'verify' : 'reset';
    const row = await codes.findOneAndDelete({
      hash: digest(d.code),
      type,
      expires: { $gt: new Date() },
      ...(actor ? { owner: actor.owner } : {}),
    });
    check(row, 'Invalid or expired email link');
    const password = await bcrypt.hash(d.password, 12);
    if (actor)
      await profiles.insertOne({
        _id: actor.owner,
        email: row.email,
        password,
      });
    else {
      await profiles.updateOne({ _id: row.owner, email: row.email }, { $set: { password } });
      await sessions.deleteMany({ owner: row.owner });
      disconnect('owner:' + row.owner);
    }
    return ok;
  }
  return { mail, consume };
};
