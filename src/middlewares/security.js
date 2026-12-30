'use strict';
const { randomUUID } = require('node:crypto');
const { limit } = require('./rateLimiter');
const helmet = require('helmet');
const { requireValue: check } = require('../services/billing.service');
module.exports = (app, policy) => {
  if (process.env.LOCAL_PROXY === '1') app.set('trust proxy', 'loopback');
  app.disable('x-powered-by');
  app.disable('etag');
  app.enable('strict routing');
  app.enable('case sensitive routing');
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'none'"],
          baseUri: ["'none'"],
        },
      },
      strictTransportSecurity: policy.production ? { maxAge: 31536000 } : false,
    }),
  );
  app.use((req, res, next) => {
    res.locals.requestId = randomUUID();
    res.set('X-Request-ID', res.locals.requestId);
    res.set('Cache-Control', 'no-store');
    const origin = req.get('Origin');
    res.vary('Origin');
    if (origin) {
      check(policy.origins.includes(origin), 'Unrecognised frontend origin', 403);
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use(limit(600));
  app.use(
    require('compression')({
      filter: (req, res) => req.method === 'GET' && require('compression').filter(req, res),
    }),
  );
};
