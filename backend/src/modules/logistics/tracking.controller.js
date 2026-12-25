const endpoint = require('../../shared/middleware/endpoint');
const service = require('./tracking.service');
exports.create = endpoint(service.create, 201, 'Error creating tracking');
exports.lookup = endpoint(service.lookup, 200, 'Error fetching tracking');
exports.updateStatus = endpoint(service.updateStatus, 200, 'Error updating status');
exports.complete = endpoint(service.complete, 200);
exports.activeForDriver = endpoint(service.activeForDriver, 200, 'Error fetching deliveries');
exports.byStatus = endpoint(service.byStatus, 200, 'Error fetching deliveries');
