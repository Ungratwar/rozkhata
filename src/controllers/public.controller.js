const { registrationService, upiService, billingService } = require('../services');
const catchAsync = require('../utils/catchAsync');
module.exports = ({ db, clock }) => ({
  join: catchAsync(async (req, res) =>
    res.status(201).json(await registrationService.join({ db, data: res.locals.input, now: clock() })),
  ),
  customer: catchAsync(async (req, res) => res.status(201).json(await registrationService.customer(db, res.locals.input))),
  claim: catchAsync(async (req, res) => {
    const token = req.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
    billingService.requireValue(token, 'Activation required', 401);
    res.json(await registrationService.claim(db, token));
  }),
  credit: catchAsync(async (req, res) => res.json(await upiService.feed(db, res.locals.input, clock()))),
});
