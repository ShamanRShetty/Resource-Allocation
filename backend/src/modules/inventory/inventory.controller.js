const endpoint = require('../../shared/middleware/endpoint');
const service = require('./inventory.service');
exports.getInventory = endpoint(service.getInventory, 200, 'Error fetching inventory');
exports.createResource = endpoint(service.createResource, 201, 'Error adding resource');
exports.listResources = endpoint(service.listResources, 200, 'Error fetching resources');
exports.getResource = endpoint(service.getResource, 200, 'Error fetching resource');
exports.updateResource = endpoint(service.updateResource, 200, 'Error updating resource');
exports.addStock = endpoint(service.addStock, 200, 'Error adding stock');
