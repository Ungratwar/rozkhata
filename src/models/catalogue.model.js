'use strict';
module.exports = (db) => ({
  accounts: db.collection('accounts'),
  products: db.collection('products'),
});
