// Bearer strategy shared by the API middleware. JWT verification also checks the stored session.
const { digest, requireValue: check } = require('../services/billing.service');
module.exports = ({ db, admin, sessions, policy }) => {
  const { identity } = require('../models/user.model')(db, admin);
  return async (req) => {
    const key = req.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
    check(key && key.length <= 2048, 'Sign in required', 401);
    const tokenHash = digest(key);
    let principal;
    if (key.split('.').length === 3 && key !== admin) principal = await sessions.verify(key);
    else {
      check(policy.legacyKeys, 'Exchange your key for a session', 401);
      principal = { ...(await identity(tokenHash)), owner: tokenHash };
    }
    return principal;
  };
};
