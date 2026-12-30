const { validate } = require('../../middlewares/validate');
const { publicValidation } = require('../../validations');
const { publicController } = require('../../controllers');
const { limit } = require('../../middlewares/rateLimiter');
module.exports = (router, api, ctx) => {
  const actions = publicController(ctx);
  const registerLimit = limit(30);
  for (const key of ['join', 'customer', 'claim'])
    router.post('/' + key, registerLimit, validate(publicValidation[key]), actions[key]);
  api.post(
    '/bank-credit',
    require('../../middlewares/webhook')(ctx.policy),
    validate(publicValidation.credit),
    actions.credit,
  );
};
