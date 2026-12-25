const express = require('express');
const router = express.Router();
const {
  signup,
  login,
  getMe,
  updateProfile,
  changePassword,
  getAllUsers,
  toggleUserActive
} = require('./auth.controller');
const { protect } = require('../../shared/middleware/auth');
const { authorize } = require('../../shared/middleware/roleCheck');

router.post('/signup', signup);
router.post('/staff', protect, authorize('admin'), signup);
router.post('/login', login);
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);
router.put('/change-password', protect, changePassword);
router.get('/users', protect, authorize('admin'), getAllUsers);
router.put('/users/:id/toggle-active', protect, authorize('admin'), toggleUserActive);
module.exports = router;
