const { cycles, requireValue } = require('../services/billing.service');
module.exports = (admin, defaults) => {
  requireValue(typeof admin === 'string' && admin.length >= 32, 'Set ADMIN_KEY to a long random secret');
  const billingCurrency = process.env.BILLING_CURRENCY || 'INR';
  requireValue(['INR', 'MMK', 'USD'].includes(billingCurrency), 'Unsupported billing currency');
  for (const n of cycles) {
    const plan = defaults[n];
    requireValue(
      Number.isSafeInteger(plan?.amount) && plan.amount > 0 && plan.amount <= 1e12,
      'Configure all four prices in paise',
    );
    if (plan.url) requireValue(new URL(plan.url).protocol === 'https:', 'Checkout must use HTTPS');
  }
  return { billingCurrency, policy: require('./security')(admin) };
};
  