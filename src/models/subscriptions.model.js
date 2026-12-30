const { str, date, positive, account } = require('./fields');
module.exports = [
  {
    ...account,
    sku: str,
    qty: positive,
    start: date,
    active: { bsonType: 'bool' },
  },
  [{ shop: 1, account: 1, sku: 1 }],
];
