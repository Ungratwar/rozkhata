const { str, date, positive } = require('./fields');
module.exports = [
  {
    requestId: str,
    actor: str,
    role: str,
    operation: str,
    at: date,
    status: positive,
  },
  [],
  [{ actor: 1, at: -1 }, { requestId: 1 }],
];
