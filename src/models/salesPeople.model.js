const { str, phone, date } = require('./fields');
module.exports = [
  {
    name: str,
    phone,
    tokenHash: str,
    active: { bsonType: 'bool' },
    created: date,
  },
  [{ phone: 1 }, { tokenHash: 1 }],
];
