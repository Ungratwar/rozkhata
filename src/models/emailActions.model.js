const { str, date, choice } = require('./fields');
module.exports = [
  {
    owner: str,
    type: choice('reset', 'verify'),
    email: str,
    hash: str,
    expires: date,
  },
  [{ hash: 1 }],
];
