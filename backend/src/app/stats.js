const Beneficiary = require('../modules/households/Beneficiary.model');
const AidLog = require('../modules/distribution/AidLog.model');
const User = require('../modules/auth/User.model');
const { AppError } = require('../shared/errors');

module.exports = async function stats(_req, res, next) {
  try {
    const [beneficiaries, aidDistributed, activeWorkers, districts] = await Promise.all([
      Beneficiary.countDocuments(Beneficiary.activeFilter()),
      AidLog.countDocuments({ status: 'completed' }),
      User.countDocuments({ role: 'field_worker', isActive: true }),
      Beneficiary.distinct('address.district', Beneficiary.activeFilter())
    ]);
    res.json({
      beneficiaries,
      aidDistributed,
      activeWorkers,
      regionsServed: districts.filter(Boolean).length
    });
  } catch {
    next(new AppError(503, 'Statistics unavailable'));
  }
};
