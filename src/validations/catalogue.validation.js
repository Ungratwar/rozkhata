'use strict';
const { J, id, amount, person } = require('./custom.validation');
module.exports = {
  shop: J.object({}),
  dashboard: J.object({}),
  account: J.object(person),
  approve: J.object({ id, code: id }),
  product: J.object({
    id: id.optional(),
    title: id,
    price: amount,
    category: id.optional(),
    unit: id.optional(),
    frequency: id.optional(),
    week: J.array().length(7).items(J.number().integer().min(0).max(1e12)),
    kind: id.optional(),
  }),
  sale: J.object({
    account: id,
    sku: id,
    qty: J.number().integer().min(1).max(10000).required(),
    request: id,
    type: J.string().valid('credit', 'paid').required(),
  }),
};
