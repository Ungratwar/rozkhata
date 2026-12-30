'use strict';
const define = require('../feature');
const schemas = require('../../validations').paymentsValidation;
const actions = require('../../controllers').paymentsController;
module.exports = (router) =>
  define(router, schemas, actions, [
    ['post', '/upi-settings', 'configure', 'payments.configure', false],
    ['post', '/proof-review', 'review', 'payments.review', false],
    ['post', '/proof-image', 'image', 'payments.image', false],
    ['post', '/proof', 'proof', 'payments.proof', false],
    ['post', '/quote', 'quote', 'payments.quote', false],
    ['post', '/confirm', 'confirm', 'payments.confirm', false],
  ]);
