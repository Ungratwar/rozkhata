'use strict';
const { Router } = require('express');
const { authorize } = require('../../middlewares/deliveryAuth');
const { validate } = require('../../validations').deliveryValidation;
const controller = require('../../controllers').deliveryController;
module.exports = (db, auth) => {
  const router = Router({ strict: true, caseSensitive: true });
  /** @openapi /v1/requirements — See src/docs/openapi.json for action schemas and examples. */
  router.post('/requirements', auth, authorize(db, 'customer'), validate('requirements'), controller(db, 'customer'));
  /** @openapi /v1/inbox — Vendor's date-specific schedule and notifications. */
  router.get('/inbox', auth, authorize(db, 'vendor'), validate('inbox'), controller(db, 'inbox'));
  /** @openapi /v1/delivery — Vendor controls, acknowledgement and settlement. */
  router.post('/delivery', auth, authorize(db, 'vendor'), validate('delivery'), controller(db, 'vendor'));
  return router;
};
