'use strict';
const service = require('../services').deliveryService;
const catchAsync = require('../utils/catchAsync');
module.exports = (db, op) =>
  catchAsync(async (req, res) => {
    const { actor, input, ctx } = res.locals;
    const result = await service[op](db, actor, op === 'inbox' ? input.day : input, ctx.now);
    req.app.locals.notify(op, actor, input).catch(() => console.warn('Notification skipped'));
    res.status(200).json(result);
  });
