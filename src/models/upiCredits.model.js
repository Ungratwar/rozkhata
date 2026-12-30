const { str, date, positive, choice } = require('./fields');
module.exports = [
  {
    shop: str,
    amount: positive,
    upi: str,
    date: str,
    source: choice('feed', 'admin'),
    created: date,
  },
  [],
  [{ shop: 1 }],
];
