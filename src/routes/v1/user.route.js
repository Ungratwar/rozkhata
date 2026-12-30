'use strict';
const define = require('../feature');
const schemas = require('../../validations').userValidation;
const actions = require('../../controllers').userController;
module.exports = (router) => define(router, schemas, actions, [['get', '/session', 'profile', 'user.profile', false]]);
