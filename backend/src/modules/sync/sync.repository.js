const Beneficiary = require('../households/Beneficiary.model');
const AidLog = require('../distribution/AidLog.model');
const Loss = require('../recovery/Loss.model');

const sources = new Map([
  ['beneficiary', { model: Beneficiary, owner: 'registeredBy' }],
  ['aid_log', { model: AidLog, owner: 'distributedBy' }],
  ['loss', { model: Loss, owner: 'reportedBy' }]
]);

// Never acknowledge another operator's record, even when operation IDs collide.
exports.findReceipt = (type, offlineId, actorId) => {
  const { model, owner } = sources.get(type);
  return model.findOne({ offlineId, [owner]: actorId }).select('_id');
};

exports.countUploaded = (type, actorId) => {
  const { model, owner } = sources.get(type);
  return model.countDocuments({ [owner]: actorId, offlineId: { $exists: true, $ne: null } });
};
