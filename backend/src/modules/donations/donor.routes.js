const express = require('express');
const router = express.Router();
const {
  getDonorStats,
  trackDonation,
  getImpact,
  verifyTransaction,
  getSupplyChain
} = require('./donor.controller');
const { protect } = require('../../shared/middleware/auth');
const { authorize } = require('../../shared/middleware/roleCheck');

router.get('/verify/:transactionHash', verifyTransaction);
router.use(protect);
router.get('/stats', authorize('donor', 'admin'), getDonorStats);
router.get('/track/:resourceId', authorize('donor', 'admin'), trackDonation);
router.get('/impact', authorize('donor', 'admin'), getImpact);
router.get('/supply-chain', authorize('donor', 'admin'), getSupplyChain);
module.exports = router;
