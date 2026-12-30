'use strict';
module.exports = (service, op) =>
  require('../utils/catchAsync')(async (req, res) => res.json(await service[op](res.locals.data, res.locals.actor)));
