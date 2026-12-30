'use strict';
const action = require('./action');
const service = require('../services').catalogueService;
module.exports = {
  shop: action(service.shop),
  product: action(service.product),
  account: action(service.account),
  approve: action(service.approve),
  sale: action(service.sale),
  dashboard: action(service.dashboard),
};
