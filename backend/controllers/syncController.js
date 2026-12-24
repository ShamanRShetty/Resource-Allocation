const Beneficiary = require('../models/Beneficiary');
const AidLog = require('../models/AidLog');
const Loss = require('../models/Loss');
const { registerRecord } = require('./beneficiaryController');
const { distributeRecord } = require('./aidController');
const { report } = require('../routes/recovery');

const handlers = new Map([
  ['beneficiary', [Beneficiary, registerRecord, 'beneficiary', 'registeredBy']],
  ['aid_log', [AidLog, distributeRecord, 'aidLog', 'distributedBy']],
  ['loss', [Loss, report, 'loss', 'reportedBy']]
]);

exports.upload = async (req, res) => {
  const { records } = req.body;
  if (!Array.isArray(records) || !records.length || records.length > 100) {
    return res.status(400).json({ success: false, message: 'Send 1–100 records' });
  }
  const results = { success: [], failed: [], duplicates: [] };
  for (const record of records) {
    const { offlineId, recordType, data } = record || {};
    try {
      if (typeof offlineId !== 'string' || !offlineId.trim() || !data || !handlers.has(recordType)) {
        throw new Error('Invalid offline record');
      }
      const [Model, save, key, owner] = handlers.get(recordType);
      const existing = await Model.findOne({ offlineId, [owner]: req.user.id });
      if (existing) {
        results.duplicates.push({ offlineId, existingId: existing.id });
        continue;
      }
      const result = await save({ body: { ...data, offlineId }, user: req.user, fromQueue: true });
      results.success.push({ recordType, offlineId, createdId: result[key].id, needsReview: result.needsReview });
    } catch (error) {
      results.failed.push({ offlineId, error: error.status ? error.message : 'Could not save record. Check the data and retry.' });
    }
  }
  res.json({ success: true, results });
};

exports.getStatus = async (req, res) => {
  try {
    const syncedBeneficiaries = await Beneficiary.countDocuments({
      registeredBy: req.user.id,
      offlineId: { $exists: true, $ne: null }
    });

    const syncedAidLogs = await AidLog.countDocuments({
      distributedBy: req.user.id,
      offlineId: { $exists: true, $ne: null }
    });

    res.json({
      success: true,
      stats: {
        syncedBeneficiaries,
        syncedAidLogs,
        totalSynced: syncedBeneficiaries + syncedAidLogs
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error getting sync status',
      error: error.message
    });
  }
};

/**
 * @route   POST /api/sync/process
 * @desc    Manual process (not needed with direct processing)
 * @access  Private (Admin)
 */
exports.processQueue = async (req, res) => {
  res.json({
    success: true,
    message: 'Records are now processed directly on upload'
  });
};

/**
 * @route   GET /api/sync/pending
 * @desc    Get pending items
 * @access  Private (Admin)
 */
exports.getPending = async (req, res) => {
  res.json({
    success: true,
    count: 0,
    message: 'Records are processed directly - no pending queue',
    items: []
  });
};

/**
 * @route   POST /api/sync/retry-failed
 * @desc    Retry failed items
 * @access  Private (Admin)
 */
exports.retryFailed = async (req, res) => {
  res.json({
    success: true,
    message: 'No retry queue - records are processed directly'
  });
};

module.exports = exports;