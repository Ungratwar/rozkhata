'use strict';
const { Server } = require('socket.io');
module.exports = (server, api, service, allowed, db) => {
  const io = new Server(server, {
    cors: { origin: allowed },
    allowRequest: (req, done) => done(null, !req.headers.origin || allowed.includes(req.headers.origin)),
  });
  server.io = io;
  io.use(async (socket, next) => {
    try {
      socket.data = await service.verify(socket.handshake.auth.token);
      next();
    } catch {
      next(new Error('Sign in again'));
    }
  });
  io.on('connection', (s) => {
    const { role, id, exp, _id } = s.data;
    s.join(role + ':' + id);
    s.join('session:' + _id);
    s.join('owner:' + s.data.owner);
    const timer = setTimeout(() => s.disconnect(true), Math.max(0, exp * 1000 - Date.now()));
    s.once('disconnect', () => clearTimeout(timer));
  });
  api.locals.notify = async (op, actor, data) => {
    if (op === 'inbox' || data.action === 'read') return;
    const a = data.account && (await db.collection('accounts').findOne({ _id: data.account, status: 'approved' }));
    if (a) io.to(op === 'customer' ? 'vendor:' + a.shop : 'customer:' + a.customer).emit('changed');
    else if (data.action === 'toggle') {
      const accounts = await db.collection('accounts').find({ shop: actor._id, status: 'approved' }).toArray();
      for (const account of accounts) io.to('customer:' + account.customer).emit('changed');
    }
  };
  api.locals.io = io;
};
