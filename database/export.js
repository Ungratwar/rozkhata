// Only the disposable sample database can be exported by this helper.
const { MongoClient, BSON } = require('mongodb');
const { defs } = require('../src/models/index');
const { writeFileSync, mkdirSync } = require('node:fs');
const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017');
async function run() {
  const db = client.db('rozkhata_demo');
  const dest = __dirname + '/collections/';
  mkdirSync(dest, { recursive: true });
  for (const name of Object.keys(defs)) {
    const c = db.collection(name),
      meta = await db.listCollections({ name }).next();
    const docs = await c.find().toArray();
    const content = {
      name,
      validator: meta.options.validator,
      indexes: await c.indexes(),
      examples: docs,
    };
    writeFileSync(dest + name + '.json', BSON.EJSON.stringify(content, null, 2, { relaxed: false }) + '\n');
    console.log(name, docs.length, content.indexes.length);
  }
}
run()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => client.close());
