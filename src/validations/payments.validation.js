'use strict';
const { J, id, amount, bank, term } = require('./custom.validation');
module.exports = {
  configure: J.object({ name: id, upi: id }),
  image: J.object({ id }),
  review: J.alternatives().try(
    J.object({
      id,
      reject: J.boolean().valid(true).required(),
      reason: J.string().max(199).required(),
    }),
    J.object({
      ...bank,
      id,
      verified: J.boolean().valid(true).required(),
      shop: id.optional(),
    }),
  ),
  proof: J.object({
    ...bank,
    ...term,
    screenshot: J.string().max(4200000).required(),
  }),
  quote: J.object({ ...term, id: id.optional(), checkout: J.boolean() }),
  confirm: J.object({
    ...term,
    id,
    ref: id,
    amount,
    version: J.number().integer().min(0),
  }),
};
