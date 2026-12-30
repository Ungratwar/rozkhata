function validateOffers(offers) {
  if (!Array.isArray(offers) || offers.length > 500) throw Error('Invalid offer list');
  const seen = new Set();
  for (const a of offers) {
    if (
      !a ||
      typeof a.code !== 'string' ||
      !(a.code === 'REFERRAL' || /^(?!REF-)[A-Z0-9_-]{3,32}$/.test(a.code)) ||
      seen.has(a.code)
    )
      throw Error('Use a unique code. REF- and REFERRAL are reserved.');
    seen.add(a.code);
    if (
      !['percent', 'flat'].includes(a.type) ||
      !Number.isSafeInteger(a.value) ||
      a.value < 1 ||
      a.value > (a.type === 'percent' ? 9999 : 1e12)
    )
      throw Error('Enter a positive discount below 100% or a fixed amount.');
    if (![0, 1, 3, 6, 12].includes(a.term) || typeof a.enabled !== 'boolean') throw Error('Invalid offer settings');
    for (const d of [a.start, a.end])
      if (
        typeof d !== 'string' ||
        (d && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d))
      )
        throw Error('Invalid date');
    if (a.start && a.end && a.start > a.end) throw Error('End date must follow start date');
  }
  return offers;
}
function quoteFee(card, v, months, raw, when, referrer) {
  const base = card.plans[months]?.amount;
  if (![1, 3, 6, 12].includes(months) || !Number.isSafeInteger(base) || typeof raw !== 'string')
    throw Error('Invalid plan or code');
  const code = raw.trim().toUpperCase();
  if (!code) return { base, discount: 0, amount: base, code: '' };
  const referral = code.startsWith('REF-'),
    today = new Date(+new Date(when) + 19800000).toISOString().slice(0, 10);
  const a = card.offers.find((x) => x.code === (referral ? 'REFERRAL' : code));
  if (!a || !a.enabled || code === 'REFERRAL' || (a.start && today < a.start) || (a.end && today > a.end))
    throw Error('Invalid or inactive code');
  if (a.term && a.term !== months) throw Error('Code not valid for this plan');
  if (referral) {
    if (v.payments.length) throw Error('Referral is for first payments only');
    if (!referrer || referrer.id === v.id || !referrer.payments.length || referrer.referral !== code)
      throw Error('Use another paid vendor’s referral code');
  }
  if (v.payments.some((p) => p.code === code)) throw Error('Code already used by this vendor');
  const discount = a.type === 'flat' ? a.value : Math.round((base * a.value) / 10000);
  if (discount < 1 || discount >= base) throw Error('Discount must leave a positive payment');
  return { base, discount, amount: base - discount, code };
}
if (typeof module !== 'undefined') module.exports = { validateOffers, quoteFee };
