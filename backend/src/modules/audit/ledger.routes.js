const express = require('express');
const router = express.Router();
const {
  getAll,
  getById,
  verifyChain,
  verifyBlock,
  search,
  getByType,
  getStats,
  initializeLedger
} = require('./ledger.controller');
const { protect } = require('../../shared/middleware/auth');
const { authorize } = require('../../shared/middleware/roleCheck');

router.get('/verify/chain', verifyChain);
router.get('/verify/block/:blockNumber', verifyBlock);
router.use(protect, authorize('field_worker', 'ngo', 'admin'));
router.get('/', getAll);
router.get('/search', search);
router.get('/stats/overview', getStats);
router.get('/types/:type', getByType);
router.post('/init', authorize('admin'), initializeLedger);
router.get('/:id', getById);
module.exports = router;
