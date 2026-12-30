'use strict';
const { Router } = require('express');
const { limit } = require('../../middlewares/rateLimiter');
const validate = require('../../validations').authValidation;
const controller = require('../../controllers').authController;
module.exports = (service) => {
  const router = Router();
  router.use(limit(60));
  for (const op of ['login', 'refresh', 'logout', 'forgot', 'link', 'confirm', 'reset', 'change']) {
    router.post(
      '/' + op,
      async (req, res, next) => {
        if (['link', 'confirm', 'change'].includes(op))
          res.locals.actor = await service.verify(req.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1]);
        if (res.locals.actor) {
          const { id, role } = res.locals.actor;
          res.locals.principal = { id, role };
        }
        next();
      },
      validate(op),
      controller(service, op),
    );
  }
  return router;
};
