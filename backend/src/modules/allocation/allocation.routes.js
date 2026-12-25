const router = require('express').Router();
const { matchSupplies, allocateResources } = require('./allocation.controller');
// Mounted behind staff authentication in logistics.routes.js.
const { authorize } = require('../../shared/middleware/roleCheck');

router.route('/match').get(matchSupplies).post(matchSupplies);
router.post('/allocate', authorize('ngo', 'admin'), allocateResources);
module.exports = router;
