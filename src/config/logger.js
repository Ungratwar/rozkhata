// Log only events and allowlisted metadata. Never pass a raw request or exception.
exports.info = (event, metadata = {}) => console.info(JSON.stringify({ level: 'info', event, ...metadata }));
exports.error = (event, requestId) => console.error(JSON.stringify({ level: 'error', event, requestId }));
