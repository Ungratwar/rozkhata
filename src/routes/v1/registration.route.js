'use strict';
const define = require('../feature');
const schemas = require('../../validations').registrationValidation;
const actions = require('../../controllers').registrationController;
module.exports = (router) =>
  define(router, schemas, actions, [
    ['post', '/register', 'register', 'registration.register', false],
    ['post', '/staff', 'staff', 'registration.staff', false],
    ['post', '/staff-status', 'status', 'registration.status', false],
    ['post', '/provision', 'provision', 'registration.provision', false],
  ]);
