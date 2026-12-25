const express = require('express');
const router = express.Router();
const { upload, getStatus, processQueue, getPending, retryFailed } = require('./sync.controller');
const { protect } = require('../../shared/middleware/auth');
const { authorize } = require('../../shared/middleware/roleCheck');

router.use(protect, authorize('field_worker', 'ngo', 'admin'));
router.post('/upload', upload);
router.get('/status', getStatus);
router.post('/process', authorize('admin'), processQueue);
router.get('/pending', authorize('admin'), getPending);
router.post('/retry-failed', authorize('admin'), retryFailed);
module.exports = router;
