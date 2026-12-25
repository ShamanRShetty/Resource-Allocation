const endpoint = require('../../shared/middleware/endpoint');
const service = require('./donation.service');
exports.createDonation = endpoint(service.createDonation, 201, 'Error recording donation');
exports.getMyDonations = endpoint(service.getMyDonations, 200, 'Error fetching donations');
exports.getDonationStats = endpoint(service.getDonationStats, 200, 'Error fetching donation statistics');
exports.getDonationById = endpoint(service.getDonationById, 200, 'Error fetching donation');
exports.getMyLedgerEntries = endpoint(service.getMyLedgerEntries, 200, 'Error fetching ledger entries');
