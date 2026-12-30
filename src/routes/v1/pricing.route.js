'use strict';
const define = require('../feature');
const schemas = require('../../validations').pricingValidation;
const actions = require('../../controllers').pricingController;
module.exports = (router) => define(router, schemas, actions, [['post', '/pricing', 'update', 'pricing.update', false]]);
