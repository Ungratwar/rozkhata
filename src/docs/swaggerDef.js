const validations = require('../validations');
const { rolesFor } = require('../config/roles');
const { Router } = require('express');
module.exports = (api, spec) => {
  api.info.title = 'RozKhata API';
  Object.assign(api.components.securitySchemes, {
    activation: { type: 'http', scheme: 'bearer', description: 'Single-use vendor activation key' },
    signature: { type: 'apiKey', in: 'header', name: 'x-bank-signature' },
    timestamp: { type: 'apiKey', in: 'header', name: 'x-bank-timestamp' },
  });
  function add(path, method, schema, summary, security = [{ bearer: [] }]) {
    const status = ['/v1/join', '/v1/register', '/v1/staff', '/v1/customer'].includes(path) ? 201 : 200;
    const op = {
      summary,
      security,
      responses: {
        [status]: { description: 'Success' },
        default: {
          description: 'Request failed',
          content: { 'application/json': { schema: { type: 'object', properties: { error: { type: 'string' } } } } },
        },
      },
    };
    if (method === 'post')
      op.requestBody = { required: true, content: { 'application/json': { schema: spec(schema.describe()) } } };
    if (path === '/v1/session')
      op.parameters = Object.entries(validations.directoryValidation.describe().keys).map(([name, d]) => ({
        name,
        in: 'query',
        schema: spec(d),
      }));
    api.paths[path] = { [method]: op };
  }
  for (const [key, schema] of Object.entries(validations.authValidation.schemas)) {
    add('/v1/auth/' + key, 'post', schema, key, ['link', 'confirm', 'change'].includes(key) ? [{ bearer: [] }] : []);
  }
  for (const [key, schema] of Object.entries(validations.publicValidation)) {
    if (key === 'credit') add('/bank-credit', 'post', schema, 'Signed bank credit', [{ signature: [], timestamp: [] }]);
    else add('/v1/' + key, 'post', schema, key, key === 'claim' ? [{ activation: [] }] : []);
  }
  for (const name of ['user', 'catalogue', 'registration', 'pricing', 'payments']) {
    const router = Router();
    router.record = (method, path, action, right, licensed, schema) =>
      add(
        '/v1' + path,
        method,
        schema,
        action + ' · ' + rolesFor(right).join(', ') + (licensed ? ' · active or grace' : ''),
      );
    require('../routes/v1/' + name + '.route')(router);
  }
  add('/health', 'get', null, 'Health', []);
};
