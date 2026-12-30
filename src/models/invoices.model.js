const { str, date, amount, array, account } = require('./fields');
module.exports = [
  {
    ...account,
    number: str,
    start: date,
    end: date,
    issued: date,
    opening: amount,
    sales: amount,
    received: amount,
    due: amount,
    entryIds: array(str),
  },
  [{ shop: 1, number: 1 }],
  [{ shop: 1, account: 1, start: 1 }],
];
