'use strict';
const action = require('./action');
const service = require('../services').pricingService;
module.exports = { update: action(service.update) };
