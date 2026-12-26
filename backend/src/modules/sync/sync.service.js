const { AppError } = require('../../shared/errors');
const { validateBatch, isRecord } = require('./sync.validator');
const { findReceipt, countUploaded } = require('./sync.repository');
const { register } = require('../households/beneficiary.service');
const { distribute } = require('../distribution/aid.service');
const { report } = require('../recovery/recovery.service');

const handlers = new Map([
  ['beneficiary', { save: register, key: 'beneficiary' }],
  ['aid_log', { save: distribute, key: 'aidLog' }],
  ['loss', { save: report, key: 'loss' }]
]);

exports.upload = async ({ body, user }) => {
  const { records } = validateBatch(body);
  const results = { success: [], failed: [], duplicates: [] };
  for (const record of records) {
    const { offlineId, recordType, data } = record || {};
    const handler = handlers.get(recordType);
    try {
      if (!handler || !isRecord(record)) throw new Error('Invalid offline record');
      if (record.owner !== String(user.id) || record.scope !== 'legacy')
        throw new AppError(403, 'Queue owner or scope mismatch');
      const existing = await findReceipt(recordType, offlineId, user.id);
      if (existing) {
        results.duplicates.push({ offlineId, existingId: existing.id });
        continue;
      }
      const result = await handler.save({ body: { ...data, offlineId }, user, fromQueue: true });
      results.success.push({
        recordType,
        offlineId,
        createdId: result[handler.key].id,
        needsReview: result.needsReview
      });
    } catch (error) {
      results.failed.push({
        offlineId,
        error: error instanceof AppError ? error.message : 'Could not save record. Check the data and retry.'
      });
    }
  }
  return { success: true, results };
};

exports.getStatus = async ({ user }) => {
  const [syncedBeneficiaries, syncedAidLogs] = await Promise.all([
    countUploaded('beneficiary', user.id),
    countUploaded('aid_log', user.id)
  ]);
  return {
    success: true,
    stats: { syncedBeneficiaries, syncedAidLogs, totalSynced: syncedBeneficiaries + syncedAidLogs }
  };
};

// Compatibility endpoints for clients predating direct replay.
exports.processQueue = async (input) => {
  return {
    success: true,
    message: 'Records are now processed directly on upload'
  };
};

exports.getPending = async (input) => {
  return {
    success: true,
    count: 0,
    message: 'Records are processed directly - no pending queue',
    items: []
  };
};

exports.retryFailed = async (input) => {
  return {
    success: true,
    message: 'No retry queue - records are processed directly'
  };
};
