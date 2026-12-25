const express = require('express');
const router = express.Router();
const { protect } = require('../../shared/middleware/auth');
const { authorize } = require('../../shared/middleware/roleCheck');
const controller = require('./tracking.controller');

router.post('/create', protect, authorize('ngo', 'admin'), controller.create);
router.get('/:trackingId', controller.lookup);
router.put('/:trackingId/status', protect, authorize('ngo', 'admin'), controller.updateStatus);
router.post('/:trackingId/complete', protect, authorize('ngo', 'admin'), controller.complete);
router.get('/driver/:driverId/active', protect, authorize('ngo', 'admin'), controller.activeForDriver);
router.get('/status/:status', protect, authorize('ngo', 'admin'), controller.byStatus);
module.exports = router;
