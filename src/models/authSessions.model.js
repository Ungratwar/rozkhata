const { str, date } = require('./fields');
module.exports = [{ owner: str, refresh: str, expires: date }, [{ refresh: 1 }], [{ owner: 1 }]];
