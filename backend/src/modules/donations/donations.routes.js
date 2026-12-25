const express = require('express');
const router = express.Router();
const {
  createDonation,
  getMyDonations,
  getDonationStats,
  getDonationById,
  getMyLedgerEntries
} = require('./donation.controller');
const { protect } = require('../../shared/middleware/auth');
const { authorize } = require('../../shared/middleware/roleCheck');

router.use(protect);
router.post('/create', authorize('donor', 'admin'), createDonation);
router.get('/my-donations', authorize('donor', 'admin'), getMyDonations);
router.get('/stats', authorize('donor', 'admin'), getDonationStats);
router.get('/ledger/my-entries', authorize('donor', 'admin'), getMyLedgerEntries);
router.get('/:id', getDonationById);
module.exports = router;
