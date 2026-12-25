const endpoint = require('../../shared/middleware/endpoint');
const service = require('./logistics.service');
exports.generateRoute = endpoint(service.generateRoute, 200, 'Error generating route');
