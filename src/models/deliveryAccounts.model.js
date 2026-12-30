const { str, date, amount, positive, choice, obj, array, item, deliveryDate } = require('./fields');
module.exports = [
  {
    shop: str,
    revision: positive,
    read: amount,
    extras: array(
      obj({
        id: str,
        sku: str,
        title: str,
        date: deliveryDate,
        qty: positive,
        address: str,
      }),
    ),
    plans: array(
      obj({
        id: str,
        archived: { bsonType: 'bool' },
        sku: str,
        title: str,
        month: str,
        qty: positive,
        days: array(choice(0, 1, 2, 3, 4, 5, 6), 1),
        start: deliveryDate,
        end: deliveryDate,
        address: str,
      }),
    ),
    away: array(obj({ id: str, start: deliveryDate, end: deliveryDate })),
    events: array(obj({ seq: positive, at: date, text: str })),
    orders: array(
      obj({
        id: str,
        at: date,
        address: str,
        items: array(item, 1),
        status: choice('New', 'Accepted', 'Declined', 'Delivered', 'Cancelled'),
        method: choice('', 'credit', 'paid'),
      }),
    ),
    drops: array(
      obj({
        id: str,
        plan: { bsonType: 'string' },
        order: { bsonType: 'string' },
        date: deliveryDate,
        at: date,
        items: array(item, 1),
        method: choice('credit', 'paid'),
        posted: { bsonType: 'bool' },
      }),
    ),
  },
  [],
  [{ shop: 1 }],
];
