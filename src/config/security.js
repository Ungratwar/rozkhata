'use strict';
const { requireValue: check } = require('../services/billing.service');
function security(admin) {
  const production = process.env.NODE_ENV === 'production';
  const origins = (
    process.env.FRONTEND_ORIGINS ||
    (production ? '' : 'http://127.0.0.1:8080,http://127.0.0.1:8081,http://localhost:8080,http://localhost:8081')
  )
    .split(',')
    .map((v) => v.trim());
  for (const v of origins) {
    const native = ['capacitor://localhost', 'https://localhost'].includes(v);
    check(
      native || (v && new URL(v).origin === v && (v.startsWith('https://') || (!production && v.startsWith('http://')))),
      'Set FRONTEND_ORIGINS to exact trusted origins',
    );
  }
  const { JWT_SECRET, BANK_FEED_KEY, BANK_WEBHOOK_SECRET } = process.env;
  const secrets = [admin, JWT_SECRET, BANK_FEED_KEY, BANK_WEBHOOK_SECRET].filter(Boolean);
  check(
    secrets.every((x) => x.length >= 32) && new Set(secrets).size === secrets.length,
    'Use separate secrets of at least 32 characters',
  );
  if (production) check(JWT_SECRET && process.env.MONGODB_URI, 'Configure production JWT_SECRET and MONGODB_URI');
  return {
    production,
    origins,
    legacyKeys: process.env.ALLOW_LEGACY_KEYS === undefined ? !production : process.env.ALLOW_LEGACY_KEYS === '1',
  };
}
module.exports = security;
