'use strict';
const { schemas, routes } = require('../validations/delivery.validation');
const fs = require('node:fs');
function spec(d) {
  if (d.type === 'alternatives') return { anyOf: d.matches.map((m) => spec(m.schema)) };
  let s = { type: d.type };
  if (d.flags?.only) s.enum = d.allow;
  for (const r of d.rules || []) {
    if (r.name === 'integer') s.type = 'integer';
    if (r.name === 'guid') s.format = 'uuid';
    if (r.name === 'unique') s.uniqueItems = true;
    if (r.name === 'pattern') s.pattern = r.args.regex.slice(1, -1);
    if (['min', 'max'].includes(r.name))
      s[r.name + (d.type === 'array' ? 'Items' : d.type === 'string' ? 'Length' : 'imum')] = r.args.limit;
  }
  if (d.items) s.items = spec(d.items[0]);
  if (d.keys) {
    s.additionalProperties = false;
    s.properties = Object.fromEntries(Object.entries(d.keys).map(([k, v]) => [k, spec(v)]));
    const fields = Object.keys(d.keys).filter((k) => d.keys[k].flags?.presence === 'required');
    if (fields.length) s.required = fields;
  }
  return s;
}
const api = {
  openapi: '3.0.3',
  info: { title: 'RozKhata deliveries', version: '6.0.0' },
  servers: [{ url: 'http://127.0.0.1:3030' }],
  security: [{ bearer: [] }],
  components: {
    securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } },
    schemas: {},
  },
  paths: {},
};
const defs = api.components.schemas;
for (const [name, schema] of Object.entries(schemas)) defs[name] = spec(schema.describe());
defs.deliver.oneOf = [{ required: ['plan'] }, { required: ['order'] }];
const json = (schema) => ({ 'application/json': { schema } });
const ref = (name) => ({ $ref: '#/components/schemas/' + name });
const values = {
  account: 'linked-account',
  revision: 1,
  sku: 'product-id',
  qty: 2,
  date: '2027-02-14',
  month: '2027-02',
  address: 'Flat 23',
  days: [0, 1, 2, 3, 4, 5, 6],
  id: 'a9ac08cc-643d-49a1-86da-618f7ff62c69',
  start: '2027-02-17',
  end: '2027-02-19',
  enabled: true,
  items: [{ sku: 'tea-id', qty: 2 }],
  total: 3000,
  method: 'credit',
};
const postman = {
  info: {
    name: 'RozKhata delivery API',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'baseUrl', value: api.servers[0].url },
    { key: 'customerKey', value: '' },
    { key: 'vendorKey', value: '' },
  ],
  item: [],
};
for (const [route, names] of Object.entries(routes)) {
  const get = route === 'inbox',
    method = get ? 'get' : 'post',
    path = '/v1/' + route,
    role = route === 'requirements' ? 'customer' : 'vendor';
  const success = get
    ? {
        type: 'object',
        properties: {
          date: { type: 'string' },
          today: { type: 'string' },
          enabled: { type: 'boolean' },
          kind: { type: 'string' },
          rows: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                account: { type: 'string' },
                revision: { type: 'integer' },
                read: { type: 'integer' },
                paused: { type: 'boolean' },
                ...Object.fromEntries(
                  ['events', 'plans', 'extras', 'away', 'orders', 'due', 'done'].map((k) => [
                    k,
                    { type: 'array', items: { type: 'object' } },
                  ]),
                ),
              },
            },
          },
        },
      }
    : {
        type: 'object',
        properties: { ok: { type: 'boolean', example: true } },
      };
  const op = {
    summary: role + ' · ' + route,
    responses: { 200: { description: 'Success', content: json(success) } },
  };
  for (const [code, description] of Object.entries({
    400: 'Invalid fields or dates',
    401: 'Sign in',
    402: 'Subscription required',
    403: 'Access denied',
    409: 'State changed or duplicate',
    413: 'Payload too large',
    500: 'Server error',
  }))
    op.responses[code] = {
      description,
      content: json({
        type: 'object',
        properties: { error: { type: 'string' } },
      }),
    };
  const examples = {};
  for (const name of names) {
    const value = { action: name };
    for (const k of defs[name].required || []) if (k !== 'action') value[k] = values[k];
    if (name === 'deliver') value.plan = values.id;
    if (!get) {
      const { error } = schemas[name].validate(value);
      if (error) throw error;
      examples[name] = { value };
    }
    postman.item.push({
      name: role + ' · ' + name,
      request: {
        method: method.toUpperCase(),
        header: [
          { key: 'Authorization', value: 'Bearer {{' + role + 'Key}}' },
          { key: 'Content-Type', value: 'application/json' },
        ],
        url: '{{baseUrl}}' + path + (get ? '?day=2027-02-14' : ''),
        ...(!get ? { body: { mode: 'raw', raw: JSON.stringify(value, null, 2) } } : {}),
      },
    });
  }
  if (get)
    op.parameters = [
      {
        in: 'query',
        name: 'day',
        schema: { type: 'string', format: 'date' },
        description: 'IST, defaults to today',
      },
    ];
  else
    op.requestBody = {
      required: true,
      content: {
        'application/json': { schema: { oneOf: names.map(ref) }, examples },
      },
    };
  api.paths[path] = { [method]: op };
}
require('./swaggerDef')(api, spec);
for (const [file, obj] of Object.entries({
  'openapi.json': api,
  'components.yml': { components: api.components },
  'delivery.postman_collection.json': postman,
}))
  fs.writeFileSync(__dirname + '/' + file, JSON.stringify(obj, null, 2) + '\n');
