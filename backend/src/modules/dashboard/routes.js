const router = require('express').Router();
const endpoint = require('../../shared/middleware/endpoint');
router.use(require('../../shared/middleware/auth').protect, (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.get('/', endpoint(require('./summary'), 200));
router.post('/', endpoint(require('./work').post));
module.exports = router;
