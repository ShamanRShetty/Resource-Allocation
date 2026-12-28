const router = require('express').Router();
const endpoint = require('../../shared/middleware/endpoint');
router.use(require('../../shared/middleware/auth').protect, (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
const registry = require('../households/registry');
router.get('/households', endpoint(registry.search, 200));
router.post('/households', endpoint(registry.register));
router.post('/households/check', endpoint(registry.check, 200));
router.get('/households/:key', endpoint(registry.profile, 200));
router.post('/households/:key', endpoint(registry.update, 200));
router.get('/', endpoint(require('./summary'), 200));
router.post('/', endpoint(require('./work').post));
module.exports = router;
