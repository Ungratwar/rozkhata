const test = require('node:test');
const assert = require('node:assert/strict');
const { rolesFor } = require('../../../src/config/roles');
const { allow } = require('../../../src/middlewares/auth');
const { inspect } = require('../../../src/middlewares/validate');
test('staff creation is reserved for admins', () => {
  assert.deepEqual(rolesFor('registration.staff'), ['admin']);
  assert.deepEqual(rolesFor('registration.register'), ['admin', 'sales']);
  assert.deepEqual(rolesFor('unknown'), []);
});
test('expired vendor cannot record a sale', () => {
  const ctx = { principal: { role: 'vendor' }, gate: { paymentOnly: true } };
  assert.throws(() => allow(rolesFor('catalogue.sale'), true)({}, { locals: { ctx } }, () => {}), { status: 402 });
});
test('reject nested operators', () =>
  assert.throws(() => inspect({ body: { fields: { $ne: 1 } } }, {}, () => {}), { status: 400 }));
