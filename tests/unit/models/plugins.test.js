const test = require('node:test');
const assert = require('node:assert/strict');
const { paginate, toJSON } = require('../../../src/models/plugins');
const person = require('../../fixtures/user.fixture');
test('staff serialization only includes approved fields', () => {
  assert.deepEqual(toJSON(person, ['_id', 'name']), { _id: 'rep-1', name: 'Sample' });
});
test('empty and last directory pages', () => {
  assert.equal(paginate([], 1, 10).totalPages, 0);
  assert.deepEqual(paginate([1, 2, 3], 2, 2), { results: [3], page: 2, limit: 2, totalPages: 2, totalResults: 3 });
});
test('collection definitions cover all 20 stores', () =>
  assert.equal(Object.keys(require('../../../src/models').defs).length, 20));
