const { date, positive, obj, array, offer } = require('./fields');
module.exports = [
  {
    offers: array(offer),
    version: positive,
    updated: date,
    amounts: obj({ 1: positive, 3: positive, 6: positive, 12: positive }),
  },
  [],
];
