const Joi = require('joi');
module.exports = Joi.object({
  list: Joi.string().valid('vendors', 'subscriptions', 'payments', 'sales-team', 'proofs').required(),
  q: Joi.string().allow('').max(120).default(''),
  filter: Joi.string().allow('').max(32).default(''),
  sort: Joi.string().valid('name', 'latest', 'due').default('name'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
});
