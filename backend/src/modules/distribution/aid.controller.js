const endpoint = require('../../shared/middleware/endpoint');
const service = require('./aid.service');
exports.distribute = endpoint(service.distribute, 201);
exports.verifyBiometric = endpoint(service.verifyBiometric, 200, 'Error verifying biometric');
exports.getHistory = endpoint(service.getHistory, 200, 'Error fetching aid history');
exports.getStats = endpoint(service.getStats, 200, 'Error fetching aid statistics');
exports.getLogById = endpoint(service.getLogById, 200, 'Error fetching aid log');
exports.cancelDistribution = endpoint(service.cancelDistribution, 200);
