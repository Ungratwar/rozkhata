// Compatibility entry point for existing process managers.
module.exports = require('../src/app');
if (require.main === module) require('../src/index').start();

