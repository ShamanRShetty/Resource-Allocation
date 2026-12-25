const express = require('express');
const router = express.Router();
const {
  distribute,
  verifyBiometric,
  getHistory,
  getStats,
  getLogById,
  cancelDistribution
} = require('./aid.controller');
const { protect } = require('../../shared/middleware/auth');
const { authorize } = require('../../shared/middleware/roleCheck');

router.use(protect, authorize('field_worker', 'ngo', 'admin'));
router.post('/distribute', authorize('field_worker', 'ngo', 'admin'), distribute);
router.post('/verify-biometric', verifyBiometric);
router.get('/history', getHistory);
router.get('/stats', getStats);
router.get('/log/:id', getLogById);
router.put('/log/:id/cancel', authorize('admin'), cancelDistribution);
module.exports = router;
