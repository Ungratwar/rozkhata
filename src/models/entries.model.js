const { str, date, positive, choice, array, item, account } = require('./fields');
module.exports = [
  {
    ...account,
    request: str,
    at: date,
    type: choice('paid', 'credit', 'payment'),
    total: positive,
    items: array(item),
  },
  [{ shop: 1, request: 1 }],
  [
    { shop: 1, account: 1, at: 1 },
    { shop: 1, at: 1 },
  ],
];
