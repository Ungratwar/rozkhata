'use strict';
const { allow } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
module.exports = (router, schema, actions, entries) => {
  for (const [method, path, action, right, licensed] of entries) {
    const roles = require('../config/roles').rolesFor(right);
    if (!schema[action] || !actions[action] || !roles.length) throw Error('Incomplete route ' + path);
    router.record?.(method, path, action, right, licensed, schema[action]);
    router[method](path, allow(roles, licensed), validate(schema[action]), actions[action]);
  }
};
