'use strict';
const Joi = require('joi');
const key = Joi.string().max(512).required(),
  id = Joi.string().guid({ version: 'uuidv4' }),
  qty = Joi.number().integer().min(1).max(10000).required();
const date = Joi.string().pattern(/^20\d\d-\d\d-\d\d$/),
  address = Joi.string().max(180).required();
const base = {
  account: key,
  revision: Joi.number().integer().min(0).required(),
};
const product = { sku: key, qty },
  requiredId = { id: id.required() },
  total = Joi.number().integer().positive().max(1e12).required();
const actions = {
  plan: {
    ...product,
    id,
    address,
    month: Joi.string()
      .pattern(/^20\d\d-\d\d$/)
      .required(),
    days: Joi.array().items(Joi.number().integer().min(0).max(6)).min(1).max(7).unique().required(),
  },
  extra: { ...product, id, address, date: date.required() },
  remove: requiredId,
  removeExtra: requiredId,
  away: { start: date.required(), end: date.required() },
  resume: requiredId,
  order: {
    items: Joi.array().items(Joi.object(product)).min(1).max(40).required(),
    total,
    address,
  },
  cancel: requiredId,
  toggle: { enabled: Joi.boolean().required() },
  read: {},
  accept: requiredId,
  decline: requiredId,
  deliver: {
    date: date.required(),
    total,
    method: Joi.string().valid('paid', 'credit').required(),
    order: id,
    plan: id,
  },
};
const schemas = { inbox: Joi.object({ day: date }) };
for (const [name, fields] of Object.entries(actions)) {
  const schema = Joi.object({
    action: Joi.string().valid(name).required(),
    ...(name === 'toggle' ? {} : base),
    ...fields,
  });
  schemas[name] = name === 'deliver' ? schema.xor('plan', 'order') : schema;
}
const routes = {
  requirements: ['plan', 'extra', 'remove', 'removeExtra', 'away', 'resume', 'order', 'cancel'],
  delivery: ['toggle', 'read', 'accept', 'decline', 'deliver'],
  inbox: ['inbox'],
};
function validate(route) {
  return (req, res, next) => {
    const input = route === 'inbox' ? req.query : req.body;
    const action = route === 'inbox' ? 'inbox' : input?.action;
    if (!routes[route].includes(action)) return res.status(400).json({ error: 'Unknown action' });
    const { value, error } = schemas[action].validate(input, {
      convert: false,
    });
    if (error) return res.status(400).json({ error: 'Check ' + error.details[0].path.join('.') });
    res.locals.input = value;
    next();
  };
}
module.exports = { validate, schemas, routes };
