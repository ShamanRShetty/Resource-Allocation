/**
 * Donation Routes
 * 
 * API endpoints for donor contributions
 */

const express = require('express');
const router = express.Router();

// Import controller
const {
  createDonation,
  getMyDonations,
  getDonationStats,
  getDonationById,
  getMyLedgerEntries
} = require('../controllers/donationController');

// Import middleware
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleCheck');

// All routes require authentication
router.use(protect);

// ========================================
// DONATION MANAGEMENT
// ========================================

// Create new donation
// POST /api/donations/create
// Allowed: donor, admin
router.post(
  '/create',
  authorize('donor', 'admin'),
  createDonation
);

// Get my donations
// GET /api/donations/my-donations
// Allowed: donor, admin
router.get(
  '/my-donations',
  authorize('donor', 'admin'),
  getMyDonations
);

// Get donation statistics
// GET /api/donations/stats
// Allowed: donor, admin
router.get(
  '/stats',
  authorize('donor', 'admin'),
  getDonationStats
);

// Get my ledger entries
// GET /api/donations/ledger/my-entries
// Allowed: donor, admin
router.get(
  '/ledger/my-entries',
  authorize('donor', 'admin'),
  getMyLedgerEntries
);

// Get single donation
// GET /api/donations/:id
router.get('/:id', getDonationById);

module.exports = router;