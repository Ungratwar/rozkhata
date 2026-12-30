const { str, date, choice, array, term, receipt } = require('./fields');
module.exports = [
  {
    currency: choice('INR', 'MMK', 'USD'),
    source: str,
    claimed: { bsonType: 'bool' },
    tokenHash: str,
    registered: date,
    months: term,
    paidUntil: { bsonType: ['date', 'null'] },
    payments: array(receipt),
  },
  [{ tokenHash: 1 }],
  [{ paidUntil: 1 }, { source: 1 }],
];
