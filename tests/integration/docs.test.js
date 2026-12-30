const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const app = require('../../src/app');
const setup = require('../utils/setupTestDB');
setup(async (db) => {
  process.env.NODE_ENV = 'development';
  const admin = randomUUID();
  const server = app(db, admin, Object.fromEntries([1, 3, 6, 12].map((m) => [m, { amount: m * 100 }])));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const docs = await (await fetch(base + '/v1/docs')).json();
    assert.ok(docs.paths['/v1/proof'].post);
    assert.ok(docs.paths['/v1/inbox'].get);
    const login = await fetch(base + '/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: admin }),
    });
    const { accessToken } = await login.json();
    assert.ok(accessToken);
    for (const path of ['/v1/session', '/session']) {
      assert.equal((await fetch(base + path)).status, 401);
      const result = await fetch(base + path, { headers: { Authorization: 'Bearer ' + accessToken } });
      assert.equal((await result.json()).role, 'admin');
    }
    console.log('PASS development API docs, JWT login and both profile path variants');
  } finally {
    server.io.close();
  }
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
