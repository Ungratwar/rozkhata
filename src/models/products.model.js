const { str, amount, positive, choice, array } = require('./fields');
module.exports = [
  {
    shop: str,
    title: str,
    category: str,
    unit: str,
    frequency: choice('none', 'daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'annual', 'other'),
    price: positive,
    week: { ...array(amount, 7), maxItems: 7 },
    active: { bsonType: 'bool' },
  },
  [{ shop: 1, title: 1 }],
  [{ shop: 1, active: 1, category: 1 }],
];
