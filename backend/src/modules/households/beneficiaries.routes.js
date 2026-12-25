const express = require('express');
const router = express.Router();
const {
  register,
  getAll,
  getById,
  update,
  verify,
  deleteBeneficiary,
  getStats,
  searchNearby,
  getEligibleForAid,
  getReviews,
  resolveReview
} = require('./beneficiary.controller');
const { protect } = require('../../shared/middleware/auth');
const { authorize } = require('../../shared/middleware/roleCheck');

router.use(protect, authorize('field_worker', 'ngo', 'admin'));
router.get('/stats/overview', getStats);
router.get('/eligible/aid', getEligibleForAid);
router.get('/nearby/:lat/:lng', searchNearby);
router.post('/', authorize('field_worker', 'ngo', 'admin'), register);
router.get('/', getAll);
router.get('/reviews', authorize('ngo', 'admin'), getReviews);
router.put('/:id/review', authorize('ngo', 'admin'), resolveReview);
router.get('/:id', getById);
router.put('/:id', authorize('field_worker', 'ngo', 'admin'), update);
router.put('/:id/verify', authorize('ngo', 'admin'), verify);
router.delete('/:id', authorize('admin'), deleteBeneficiary);
module.exports = router;
