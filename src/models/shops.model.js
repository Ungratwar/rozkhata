const { str, choice } = require('./fields');
module.exports = [
  {
    name: str,
    owner: str,
    kind: choice('tea', 'press', 'cart', 'canteen', 'general', 'water', 'milk'),
  },
  [],
  [{ owner: 1 }],
];
