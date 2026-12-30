const str = { bsonType: 'string', minLength: 1 },
  phone = { ...str, pattern: '^\\+[1-9][0-9]{7,14}$' };
const date = { bsonType: 'date' },
  amount = { bsonType: ['int', 'long'], minimum: 0, maximum: 1000000000000 };
const positive = { ...amount, minimum: 1 },
  choice = (...values) => ({ enum: values });
const obj = (properties) => ({
  bsonType: 'object',
  properties,
  additionalProperties: false,
  required: Object.keys(properties),
});
const array = (items, minItems = 0) => ({ bsonType: 'array', items, minItems });
const item = obj({ sku: str, title: str, price: positive, qty: positive });
const account = { shop: str, account: str };
const term = choice(1, 3, 6, 12);
const receipt = obj({
  currency: str,
  ref: str,
  amount: positive,
  months: term,
  confirmed: date,
  start: date,
  end: date,
});
Object.assign(receipt.properties, {
  base: positive,
  discount: amount,
  code: { bsonType: 'string' },
});
const offer = obj({
  code: str,
  type: choice('percent', 'flat'),
  value: positive,
  term: choice(0, 1, 3, 6, 12),
  enabled: { bsonType: 'bool' },
  start: { bsonType: 'string' },
  end: { bsonType: 'string' },
});
const deliveryDate = {
  bsonType: 'string',
  pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$',
};
module.exports = {
  str,
  phone,
  date,
  amount,
  positive,
  choice,
  obj,
  array,
  item,
  account,
  term,
  receipt,
  offer,
  deliveryDate,
};
