'use strict';
module.exports = (e, req, res, next) => {
  if (res.headersSent) return next(e);
  if (e.code === 121) return res.status(400).json({ error: 'Invalid fields' });
  if (e.code === 11000) return res.status(409).json({ error: 'Duplicate payment reference, screenshot or account' });
  if (e.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  if (e.status === 413) return res.status(413).json({ error: 'Request too large' });
  if (e.status === 415) return res.status(415).json({ error: 'Unsupported encoding' });
  if (e.type === 'entity.verify.failed' || e.type === 'request.aborted')
    return res.status(400).json({ error: 'Invalid request' });
  const status = e.status >= 400 && e.status < 500 ? e.status : 500;
  res.status(status).json({ error: status === 500 ? 'Request failed' : e.message });
};
