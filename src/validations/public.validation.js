const { J, person, registration, bank, id } = require('./custom.validation');
module.exports = {
  join: registration,
  customer: J.object(person),
  claim: J.object({}),
  credit: J.object({ ...bank, shop: id }),
};
