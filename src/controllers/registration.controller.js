'use strict';
const action = require('./action');
const service = require('../services').registrationService;
module.exports = {
  register: action(service.register, 201),
  staff: action(service.staff, 201),
  status: action(service.status),
  provision: action(service.provision, 201),
};
