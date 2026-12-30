module.exports = (value) => {
  const raw = typeof value === 'string' ? value.replace(/[ ()-]/g, '') : '';
  const phone = raw.startsWith('+') ? raw : '+91' + raw;
  if (!/^\+[1-9]\d{7,14}$/.test(phone) || (phone.startsWith('+91') && !/^\+91[6-9]\d{9}$/.test(phone)))
    throw Object.assign(new Error('Invalid mobile'), { status: 400 });
  return phone;
};
