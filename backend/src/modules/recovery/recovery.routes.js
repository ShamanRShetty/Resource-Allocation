const router = require('express').Router();
const { protect } = require('../../shared/middleware/auth');
const { authorize } = require('../../shared/middleware/roleCheck');
const controller = require('./recovery.controller');

router.use(protect, authorize('field_worker', 'ngo', 'admin'));
router.post('/', controller.report);
router.post('/programs', authorize('ngo', 'admin'), controller.createProgram);
router.get('/', controller.listCases);
router.patch('/:id', authorize('ngo', 'admin'), controller.updateCase);
module.exports = router;
