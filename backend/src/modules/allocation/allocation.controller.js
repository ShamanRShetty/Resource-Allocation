const endpoint = require('../../shared/middleware/endpoint');
const service = require('./allocation.service');
exports.matchSupplies = endpoint(service.matchSupplies, 200, 'Error matching supplies');
exports.allocateResources = endpoint(service.allocateResources, 200);
