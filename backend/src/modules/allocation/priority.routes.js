const express = require('express');
const router = express.Router();
const { protect } = require('../../shared/middleware/auth');
const { authorize } = require('../../shared/middleware/roleCheck');
const controller = require('./priority.controller');

router.use(protect, authorize('field_worker', 'ngo', 'admin'));
router.get('/dashboard', controller.dashboard);
router.get('/by-level/:level', controller.byLevel);
router.post('/update/:id', authorize('field_worker', 'ngo', 'admin'), controller.update);
router.post('/update-all', authorize('admin'), controller.updateAll);
router.get('/map-data', controller.mapData);
router.get('/stats', controller.stats);
module.exports = router;
