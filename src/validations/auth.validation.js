'use strict';
const J = require('joi');
const email = J.string()
  .trim()
  .lowercase()
  .email({ tlds: { allow: false } })
  .max(254)
  .required();
const password = J.string().min(8).max(72, 'utf8').required();
const code = J.string().hex().length(64).required();
const refresh = J.object({ refreshToken: code });
const schemas = {
  login: J.alternatives(J.object({ key: J.string().max(512).required() }), J.object({ email, password })),
  refresh,
  logout: refresh,
  forgot: J.object({ email }),
  link: J.object({ email }),
  confirm: J.object({ code, password }),
  reset: J.object({ code, password }),
  change: J.object({ current: password, password }),
};
module.exports = (op) => (req, res, next) => {
  const { error, value } = schemas[op].validate(req.body);
  if (error)
    return res.status(400).json({
      error: 'Check ' + (error.details[0].path.join('.') || 'credentials'),
    });
  res.locals.data = value;
  next();
};

module.exports.schemas = schemas;
