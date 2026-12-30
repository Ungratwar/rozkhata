'use strict';
const action = require('./action');
const service = require('../services').userService;
module.exports = { profile: action(service.profile) };
