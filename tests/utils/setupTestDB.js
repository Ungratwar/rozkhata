const { MongoClient } = require('mongodb');
const { randomUUID } = require('node:crypto');
const { init } = require('../../src/models');
module.exports = async (run) => {
  const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017', { serverSelectionTimeoutMS: 5000 });
  const db = client.db('rk_test_' + randomUUID());
  try {
    await init(db);
    await run(db);
  } finally {
    try {
      await db.dropDatabase();
    } finally {
      await client.close();
    }
  }
};
