const endpoint = require('../../shared/middleware/endpoint');
const service = require('./priority.service');
exports.dashboard = endpoint(service.dashboard, 200, 'Error loading dashboard');
exports.byLevel = endpoint(service.byLevel, 200, 'Error fetching beneficiaries');
exports.update = endpoint(service.update, 200, 'Error updating score');
exports.updateAll = endpoint(service.updateAll, 200, 'Error starting bulk update');
exports.mapData = endpoint(service.mapData, 200, 'Error loading map data');
exports.stats = endpoint(service.stats, 200, 'Error loading statistics');
