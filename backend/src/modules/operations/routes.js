const router = require('express').Router();
const { protect } = require('../../shared/middleware/auth');
const endpoint = require('../../shared/middleware/endpoint');
const { contexts, managers, read, change } = require('./service');
const { AppError } = require('../../shared/errors');
router.use(require('../auth/security').audit, protect, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next(req.user.role === 'donor' ? new AppError(403, 'Staff only') : undefined);
});
router.post('/replay', endpoint(require('./service').replay, 200));
router.get('/managers', endpoint(managers, 200));
router.get('/contexts', endpoint(contexts, 200));
router.get('/:kind', endpoint(read, 200));
router.get('/:kind/:key', endpoint(read, 200));
router.post(
  '/:kind',
  endpoint((input) => change('create', input))
);
router.patch(
  '/:kind/:key',
  endpoint((input) => change('update', input), 200)
);
router.delete(
  '/:kind/:key',
  endpoint((input) => change('delete', input), 200)
);
module.exports = router;
