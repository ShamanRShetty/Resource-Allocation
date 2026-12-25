const endpoint = require('../../shared/middleware/endpoint');
const service = require('./recovery.service');
exports.report = endpoint(service.report, 201);
exports.createProgram = endpoint(service.createProgram, 201);
exports.listCases = endpoint(service.listCases, 200);
exports.updateCase = endpoint(service.updateCase, 200);
