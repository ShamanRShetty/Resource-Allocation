const endpoint = require('../../shared/middleware/endpoint');
const service = require('./sync.service');
exports.upload = endpoint(service.upload, 200);
exports.getStatus = endpoint(service.getStatus, 200, 'Error getting sync status');
exports.processQueue = endpoint(service.processQueue, 200);
exports.getPending = endpoint(service.getPending, 200);
exports.retryFailed = endpoint(service.retryFailed, 200);
