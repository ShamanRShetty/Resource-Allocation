const express = require('express');
const router = express.Router();
const { generateRoute } = require('./logistics.controller');
const { protect } = require('../../shared/middleware/auth');
const { authorize } = require('../../shared/middleware/roleCheck');

router.use(protect, authorize('field_worker', 'ngo', 'admin'));
// Existing /api/logistics paths are shared by three features.
router.use(require('../inventory/inventory.routes'));
router.use(require('../allocation/allocation.routes'));
router.post('/route', generateRoute);
module.exports = router;
