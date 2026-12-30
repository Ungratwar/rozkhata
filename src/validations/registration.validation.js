'use strict';
const { J, person, registration, id, months } = require('./custom.validation');
module.exports = {
  register: registration,
  staff: J.object(person),
  status: J.object({ id, active: J.boolean().required() }),
  provision: J.object({ id, months }),
};
