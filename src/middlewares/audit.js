'use strict';
const { randomUUID } = require('node:crypto');
// Only log route templates and authenticated identifiers, never request or response contents.
module.exports = (db) => (req, res, next) => {
  const json = res.json.bind(res);
  res.json = (body) => {
    if (req.method === 'GET' && res.statusCode < 400) return json(body);
    const principal = res.locals.principal;
    const route = typeof req.route?.path === 'string' ? req.route.path : 'unmatched';
    const record = {
      _id: randomUUID(),
      at: new Date(),
      requestId: res.locals.requestId || randomUUID(),
      actor: principal?.id || 'anonymous',
      role: principal?.role || 'public',
      operation: req.method + ' ' + route,
      status: res.statusCode,
    };
    // A transient logging failure must not cause a committed sale to be submitted twice.
    return db
      .collection('auditEvents')
      .insertOne(record)
      .catch(() => require('../config/logger').error('Audit write failed', record.requestId))
      .then(() => json(body));
  };
  next();
};
