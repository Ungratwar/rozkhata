'use strict';
const J = require('joi');
const id = J.string().trim().max(100).required(),
  amount = J.number().integer().min(1).max(1e12).required(),
  months = J.number().valid(1, 3, 6, 12).required();
const person = { phone: J.string().min(8).max(32).required(), name: id };
const registration = J.object({
  ...person,
  shop: id,
  months,
  kind: J.string().valid('tea', 'milk', 'water', 'press', 'general', 'cart', 'canteen').required(),
  currency: J.string().valid('INR', 'MMK', 'USD'),
  source: J.string().strip(),
});
const term = { months, code: J.string().max(64).allow('') };
const bank = {
  date: J.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required(),
  amount,
  upi: id,
  ref: J.string()
    .pattern(/^\d{12}$/)
    .required(),
};
module.exports = { J, id, amount, months, person, registration, term, bank };
