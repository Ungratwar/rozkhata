const { Router } = require('express');
const sharedRoutes = [
  require('./user.route'),
  require('./catalogue.route'),
  require('./registration.route'),
  require('./pricing.route'),
  require('./payments.route'),
];
module.exports = (api, ctx) => {
  const { db, sessions, defaults, billingCurrency } = ctx;
  if (process.env.NODE_ENV === 'development') api.get('/v1/docs', require('./docs.route'));
  api.use('/v1/auth', require('./auth.route')(sessions));
  const shared = Router({ caseSensitive: true, strict: true });
  require('./public.route')(shared, api, ctx);
  const auth = require('../../middlewares/auth')(ctx);
  api.use('/v1', require('./delivery.route')(db, auth));
  shared.use(auth);
  shared.use((req, res, next) => {
    Object.assign(res.locals.ctx, {
      defaults,
      billingCurrency,
      disconnect: (room) => api.locals.io.in(room).disconnectSockets(true),
    });
    next();
  });
  sharedRoutes.forEach((register) => register(shared));
  // Reuse the same middleware and limits for legacy paths and the Angular /v1 namespace.
  shared.use((req, res) => res.status(404).json({ error: 'Unknown route' }));
  api.use('/v1', shared);
  api.use(shared);
};
