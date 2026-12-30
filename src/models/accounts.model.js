const { str, phone, choice } = require('./fields');
module.exports = [
  {
    shop: str,
    name: str,
    phone,
    customer: { bsonType: ['null', 'string'] },
    status: choice('pending', 'approved', 'revoked'),
  },
  [{ shop: 1, phone: 1 }],
  [
    { customer: 1, status: 1 },
    { phone: 1, status: 1 },
  ],
];
