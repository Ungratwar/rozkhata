'use strict';
const catchAsync = require('../utils/catchAsync');
module.exports = (operation, status = 200) =>
  catchAsync(async (req, res) => {
    const ctx = { ...res.locals.ctx, data: res.locals.input, query: req.query };
    const result = await operation(ctx);
    res.status(status).json(result);
  });
