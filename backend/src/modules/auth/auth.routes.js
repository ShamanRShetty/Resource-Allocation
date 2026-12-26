const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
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
const { permit } = require('./permissions');
const { audit, issue, redeem, factor, Event } = require('./security');
const endpoint = require('../../shared/middleware/endpoint');
const User = require('./User.model');
const { AppError } = require('../../shared/errors');
const limit = (max) =>
  rateLimit({
    windowMs: 15 * 60000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, 'Too many attempts. Try again later.'))
  });
const attempts = limit(15);
const admin = permit('accounts');
router.use(audit, limit(300));
router.post('/signup', attempts, signup);
router.post('/login', attempts, login);
router.post('/redeem', attempts, endpoint(redeem, 200));
router.use(protect);
router.post('/staff', admin, signup);
router.get('/me', getMe);
router.put('/profile', updateProfile);
router.put('/change-password', attempts, changePassword);
router.post(
  '/logout',
  endpoint(async ({ user }) => {
    await User.updateOne({ _id: user.id }, { $inc: { sessionVersion: 1 } });
    return { success: true };
  }, 200)
);
router.post('/mfa/:action', attempts, endpoint(factor, 200));
router.get('/users', admin, getAllUsers);
router.post('/invitations', admin, endpoint(issue));
router.post('/users/:id/reset', admin, endpoint(issue));
router.put('/users/:id/toggle-active', admin, toggleUserActive);
router.get(
  '/events',
  permit('audit'),
  endpoint(() => Event.find().sort({ at: -1 }).limit(100), 200)
);
module.exports = router;
