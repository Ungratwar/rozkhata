const { obj, str } = require('./fields');
const defs = {
  auditEvents: require('./auditEvents.model'),
  authSessions: require('./authSessions.model'),
  emailProfiles: require('./emailProfiles.model'),
  emailActions: require('./emailActions.model'),
  deliverySettings: require('./deliverySettings.model'),
  deliveryAccounts: require('./deliveryAccounts.model'),
  upiSettings: require('./upiSettings.model'),
  upiCredits: require('./upiCredits.model'),
  paymentProofs: require('./paymentProofs.model'),
  saasPricing: require('./saasPricing.model'),
  salesPeople: require('./salesPeople.model'),
  customerKeys: require('./customerKeys.model'),
  vendorLicences: require('./vendorLicences.model'),
  users: require('./users.model'),
  shops: require('./shops.model'),
  accounts: require('./accounts.model'),
  products: require('./products.model'),
  subscriptions: require('./subscriptions.model'),
  entries: require('./entries.model'),
  invoices: require('./invoices.model'),
};
const rules = {
  accounts: {
    $or: [
      { status: 'approved', customer: { $type: 'string', $ne: '' } },
      { status: { $ne: 'approved' }, customer: null },
    ],
  },
  entries: {
    $or: [
      { type: 'payment', items: { $size: 0 }, account: { $ne: 'walk-in' } },
      {
        $and: [
          {
            $or: [{ type: 'paid' }, { type: 'credit', account: { $ne: 'walk-in' } }],
          },
          {
            $expr: {
              $eq: [
                '$total',
                {
                  $sum: {
                    $map: {
                      input: '$items',
                      as: 'i',
                      in: { $multiply: ['$$i.price', '$$i.qty'] },
                    },
                  },
                },
              ],
            },
          },
        ],
      },
    ],
  },
  invoices: {
    $expr: {
      $and: [
        { $lt: ['$start', '$end'] },
        {
          $eq: ['$due', { $subtract: [{ $add: ['$opening', '$sales'] }, '$received'] }],
        },
      ],
    },
  },
};
async function init(db) {
  const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
  for (const [name, [fields, unique, indexes = []]] of Object.entries(defs)) {
    const validator = {
      $jsonSchema: obj({ _id: str, ...fields }),
      ...rules[name],
    };
    if (!existing.has(name)) await db.createCollection(name, { validator });
    else {
      const previous = (await db.listCollections({ name }).next()).options.validator;
      const equal = require('node:util').isDeepStrictEqual;
      if (!equal(previous, validator)) {
        const legacy = structuredClone(validator);
        if (name === 'vendorLicences') {
          const props = legacy.$jsonSchema.properties.payments.items.properties;
          for (const k of ['base', 'discount', 'code']) delete props[k];
        }
        if (name === 'shops') {
          const kinds = legacy.$jsonSchema.properties.kind.enum;
          kinds.pop();
          if (!equal(legacy, previous)) kinds.pop();
        }
        if (!['shops', 'vendorLicences'].includes(name) || !equal(legacy, previous))
          throw Error('Different validator: ' + name);
        await db.command({ collMod: name, validator });
      }
    }
    if (['emailActions', 'authSessions'].includes(name))
      await db.collection(name).createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
    if (name === 'vendorLicences')
      await db.collection(name).createIndex(
        { 'payments.ref': 1 },
        {
          unique: true,
          partialFilterExpression: { 'payments.ref': { $exists: true } },
        },
      );
    if (name === 'paymentProofs')
      for (const field of ['ref', 'hash'])
        await db.collection(name).createIndex(
          { [field]: 1 },
          {
            unique: true,
            partialFilterExpression: {
              status: {
                $in: ['Pending', 'Activating', 'Activated', 'Conflict'],
              },
            },
          },
        );
    for (const k of unique) await db.collection(name).createIndex(k, { unique: true });
    for (const k of indexes) await db.collection(name).createIndex(k);
  }
}
module.exports = { init, defs };
