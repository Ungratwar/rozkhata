const docs = require('../../docs/openapi.json');
module.exports = (req, res) => res.json(docs);
