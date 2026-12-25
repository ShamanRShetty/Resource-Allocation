const endpoint = require('../../shared/middleware/endpoint');
const service = require('./donor.service');
exports.getDonorStats = endpoint(service.getDonorStats, 200, 'Error fetching donor statistics');
exports.trackDonation = endpoint(service.trackDonation, 200, 'Error tracking donation');
exports.getImpact = endpoint(service.getImpact, 200, 'Error fetching impact report');
exports.verifyTransaction = endpoint(service.verifyTransaction, 200, 'Error verifying transaction');
exports.getSupplyChain = endpoint(service.getSupplyChain, 200, 'Error fetching supply chain');
