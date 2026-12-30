'use strict';
const action = require('./action');
const service = require('../services').paymentsService;
module.exports = {
  configure: action(service.configure),
  review: action(service.review),
  image: action(service.image),
  proof: action(service.proof, 201),
  quote: action(service.quote),
  confirm: action(service.confirm),
};
