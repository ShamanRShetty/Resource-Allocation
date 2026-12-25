const router = require('express').Router();
const inventory = require('./inventory.controller');
const { authorize } = require('../../shared/middleware/roleCheck');
// Mounted behind staff authentication in logistics.routes.js.

router.get('/inventory', inventory.getInventory);
router.post('/resources', authorize('ngo', 'admin', 'donor'), inventory.createResource);
router.get('/resources', inventory.listResources);
router.get('/resources/:id', inventory.getResource);
router.put('/resources/:id', authorize('ngo', 'admin'), inventory.updateResource);
router.post('/resources/:id/add-stock', authorize('ngo', 'admin', 'donor'), inventory.addStock);
module.exports = router;
