'use strict';
const define = require('../feature');
const schemas = require('../../validations').catalogueValidation;
const actions = require('../../controllers').catalogueController;
module.exports = (router) =>
  define(router, schemas, actions, [
    ['get', '/shop', 'shop', 'catalogue.shop', true],
    ['post', '/product', 'product', 'catalogue.product', true],
    ['post', '/account', 'account', 'catalogue.account', true],
    ['post', '/approve', 'approve', 'catalogue.approve', true],
    ['post', '/sale', 'sale', 'catalogue.sale', true],
    ['get', '/dashboard', 'dashboard', 'catalogue.dashboard', true],
  ]);
