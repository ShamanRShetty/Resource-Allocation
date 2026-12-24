/**
 * Aid Distribution Controller
 * 
 * Handles aid distribution, biometric verification, and logging.
 * 
 * Functions:
 * - distribute: Distribute aid to beneficiary
 * - verifyBiometric: Verify beneficiary using face image
 * - getHistory: Get aid distribution history
 * - getStats: Get distribution statistics
 */

const AidLog = require('../models/AidLog');
const Beneficiary = require('../models/Beneficiary');
const Resource = require('../models/Resource');
const Delivery = require('../models/DeliveryTracking');
const Ledger = require('../models/Ledger');
const { compareFaces } = require('../utils/biometric');

/**
 * @route   POST /api/aid/distribute
 * @desc    Distribute aid to beneficiary
 * @access  Private (Field Worker, NGO, Admin)
 */
const { validCapture, reject, point, transaction, endpoint } = require('../utils/relief');

async function distribute(req) {
  return transaction(async () => {
    const {
      beneficiaryId,
      items, // Array of { resourceId, itemType, itemName, quantity, unit, estimatedValue }
      verificationMethod,
      biometricData,
      distributionLocation,
      distributionSite,
      notes
    } = req.body;

    // Validate required fields
    if (typeof beneficiaryId !== 'string' || !beneficiaryId || !Array.isArray(items) || items.length === 0) {
      reject(400, 'Beneficiary ID and items are required');
    }
    

    // Find beneficiary
    const beneficiary = await Beneficiary.findById(beneficiaryId);
    if (!beneficiary) {
      reject(404, 'Beneficiary not found');
    }

    // Check if beneficiary is eligible for aid
    if (!beneficiary.isEligibleForAid()) {
      reject(400, 'Beneficiary is not eligible for aid at this time');
    }

    // Check duplicate review status: pending or duplicate blocks aid with 409
    if (beneficiary.duplicateReview?.status === 'pending') {
      reject(409, 'Aid distribution blocked: Beneficiary has a pending duplicate review due to an identity match.');
    }

    if (beneficiary.duplicateReview?.status === 'duplicate') {
      reject(409, 'Aid distribution blocked: Beneficiary has been identified as a duplicate.');
    }

    // Biometric verification if provided
    let biometricVerification = null;
    let actualVerificationMethod = verificationMethod || 'manual';
    let actualVerificationNote = notes || '';

    // Check if beneficiary has an enrolled face
    const hasEnrolledFace = beneficiary.faceStatus === 'enrolled' ||
      (beneficiary.biometric?.faceEmbedding && beneficiary.biometric.faceEmbedding.length === 128) ||
      Boolean(beneficiary.biometric?.faceImagePath);

    if (hasEnrolledFace) {
      if (!verificationMethod) {
        reject(400, 'Verification method is required for an enrolled beneficiary');
      }

      if (!['biometric', 'face', 'manual'].includes(verificationMethod)) {
        reject(400, 'Invalid verification method for face-enrolled beneficiary');
      }

      if (verificationMethod === 'manual') {
        // Enforce role restriction: only ngo and admin can manually override
        if (!['ngo', 'admin'].includes(req.user.role)) {
          reject(403, 'Field workers cannot manually override verification for enrolled beneficiaries');
        }

        // Reason must be at least 10 characters
        if (!notes || typeof notes !== 'string' || notes.trim().length < 10) {
          reject(400, 'Manual verification reason required (min 10 characters)');
        }

        actualVerificationMethod = 'manual';
        actualVerificationNote = notes.trim();
      }
    }

    if (beneficiary.duplicateReview?.status === 'possible') {
      actualVerificationNote = (actualVerificationNote ? actualVerificationNote + ' | ' : '') +
        `Flagged: Possible duplicate face match with ${beneficiary.duplicateReview.matchedBeneficiaryId} (dist: ${beneficiary.duplicateReview.distance})`;
    }

    if (verificationMethod === 'biometric' || verificationMethod === 'face') {
      if (!validCapture(biometricData)) {
        reject(400, 'Biometric face data is required for face verification');
      }

      // Check if beneficiary has stored embedding or image
      const storedData = (beneficiary.biometric?.faceEmbedding && beneficiary.biometric.faceEmbedding.length === 128)
        ? beneficiary.biometric.faceEmbedding
        : beneficiary.biometric?.faceImagePath;

      if (!storedData) {
        reject(400, 'No biometric data registered for this beneficiary');
      }

      const verificationResult = await compareFaces(storedData, biometricData);

      biometricVerification = {
        verified: verificationResult.match,
        confidence: verificationResult.confidence,
        distance: verificationResult.distance,
        timestamp: new Date()
      };

      if (!verificationResult.match) {
        reject(400, 'Biometric verification failed: Face does not match registered beneficiary');
      }

      actualVerificationMethod = 'face';
      console.log('[AID] ✅ Biometric verification passed:', verificationResult);
    } else if (verificationMethod === 'manual') {
      actualVerificationMethod = 'manual';
    }

    // Update resource inventory
    if (!['face','manual'].includes(actualVerificationMethod) ||
        (actualVerificationMethod === 'manual' && (typeof notes !== 'string' || !notes.trim()))) {
      reject(400, 'Face verification or a manual verification reason is required');
    }
    const issued = [];
    for (const item of items) {
      if (!item?.resourceId || !Number.isFinite(item.quantity) || item.quantity <= 0) reject(400, 'Invalid stock item');
      const resource = await Resource.findById(item.resourceId);
      if (!resource) reject(404, 'Resource not found');
      await resource.recordDistribution(item.quantity, beneficiaryId);
      issued.push({ resourceId: resource._id, itemType: resource.type, itemName: resource.name,
        quantity: item.quantity, unit: resource.unit, estimatedValue: resource.unitValue });
    }

    // Eligibility covers a whole handover, so do not strand uncollected reservations.
    const remaining = await Resource.find({ 'reservations.beneficiary': beneficiaryId });
    for (const resource of remaining) {
      resource.releaseHousehold(beneficiaryId);
      await resource.save();
    }
    let trackingId;
    if (req.body.trackingId) {
      trackingId = String(req.body.trackingId).trim();
      const delivery = await Delivery.findOne({ trackingId, beneficiary: beneficiaryId, status: 'OUT_FOR_DELIVERY' });
      if (!delivery) reject(409, 'Check delivery ID, recipient and dispatch status');
      delivery.items = issued;
      await delivery.updateStatus('DELIVERED', delivery.destination.coordinates, 'Verified handover', req.user.id);
    }
    const beneficiarySnapshot = {
      name: beneficiary.name,
      nationalId: beneficiary.nationalId,
      location: beneficiary.location
    };

    // Parse distribution location
    const parsedLocation = point(distributionLocation?.latitude, distributionLocation?.longitude) || null;
    const aidLog = await AidLog.create({
      beneficiary: beneficiaryId,
      beneficiarySnapshot,
      items: issued,
      trackingId,
      offlineId: req.body.offlineId,
      createdOffline: !!req.fromQueue,
      distributedBy: req.user.id,
      distributionDate: new Date(),
      distributionLocation: parsedLocation,
      distributionSite,
      verificationMethod: actualVerificationMethod,
      verificationNote: actualVerificationNote,
      biometricMatch: biometricVerification,
      notes
    });

    // Update beneficiary aid tracking
    beneficiary.recordAidReceived();
    await beneficiary.updateVulnerabilityScore();

    // Add to blockchain ledger
    const ledgerEntry = await Ledger.addBlock(
      'aid_distribution',
      {
        aidLogId: aidLog._id,
        trackingId,
        beneficiaryId: beneficiary._id,

        items: issued.map(i => ({ resourceId: i.resourceId, type: i.itemType, quantity: i.quantity })),
        totalValue: aidLog.totalValue,
        distributedBy: req.user.id,
        timestamp: new Date()
      },
      req.user.id,
      'Aid distributed'
    );

    // Link ledger entry to aid log
    aidLog.ledgerEntry = ledgerEntry._id;
    aidLog.transactionHash = ledgerEntry.hash;
    await aidLog.save();

    return {
      success: true,
      message: 'Aid distributed successfully',
      aidLog,
      ledgerHash: ledgerEntry.hash,
      beneficiary: {
        id: beneficiary._id,
        name: beneficiary.name,
        aidCount: beneficiary.aidCount
      }
    };
  });
}
exports.distributeRecord = distribute;
exports.distribute = endpoint(distribute);

/**
 * @route   POST /api/aid/verify-biometric
 * @desc    Verify beneficiary using biometric (face image)
 * @access  Private
 */
exports.verifyBiometric = async (req, res) => {
  try {
    const { beneficiaryId, faceImageData } = req.body;

    if (!beneficiaryId || !validCapture(faceImageData)) {
      return res.status(400).json({
        success: false,
        message: 'Beneficiary ID and face image data are required'
      });
    }

    // Find beneficiary
    const beneficiary = await Beneficiary.findById(beneficiaryId);
    if (!beneficiary) {
      return res.status(404).json({
        success: false,
        message: 'Beneficiary not found'
      });
    }

    // Check if beneficiary has biometric data
    const storedData = (beneficiary.biometric?.faceEmbedding && beneficiary.biometric.faceEmbedding.length === 128)
      ? beneficiary.biometric.faceEmbedding
      : beneficiary.biometric?.faceImagePath;

    if (!storedData) {
      return res.status(400).json({
        success: false,
        message: 'No biometric data registered for this beneficiary'
      });
    }

    // Compare faces
    const result = await compareFaces(
      storedData,
      faceImageData
    );

    res.json({
      success: true,
      verified: result.match,
      match: result.match,
      confidence: result.confidence,
      distance: result.distance,
      beneficiary: {
        id: beneficiary._id,
        name: beneficiary.name,
        eligibleForAid: beneficiary.isEligibleForAid()
      }
    });

  } catch (error) {
    console.error('Verify biometric error:', error);
    res.status(500).json({
      success: false,
      message: 'Error verifying biometric',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/aid/history
 * @desc    Get aid distribution history
 * @access  Private
 */
exports.getHistory = async (req, res) => {
  try {
    const {
      beneficiaryId,
      distributorId,
      startDate,
      endDate,
      status,
      page = 1,
      limit = 50
    } = req.query;

    // Build query
    const query = {};
    if (beneficiaryId) query.beneficiary = beneficiaryId;
    if (distributorId) query.distributedBy = distributorId;
    if (status) query.status = status;

    // Date range
    if (startDate || endDate) {
      query.distributionDate = {};
      if (startDate) query.distributionDate.$gte = new Date(startDate);
      if (endDate) query.distributionDate.$lte = new Date(endDate);
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Execute query
    const logs = await AidLog.find(query)
      .populate('beneficiary', 'name nationalId')
      .populate('distributedBy', 'name email organization')
      .sort({ distributionDate: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await AidLog.countDocuments(query);

    res.json({
      success: true,
      count: logs.length,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      logs
    });

  } catch (error) {
    console.error('Get aid history error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching aid history',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/aid/stats
 * @desc    Get aid distribution statistics
 * @access  Private
 */
exports.getStats = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    // Get overall statistics
    const stats = await AidLog.getStatistics(startDate, endDate);

    // Get distribution by type
    const byType = await AidLog.getDistributionByType();

    // Recent distributions
    const recentDistributions = await AidLog.find({ status: 'completed' })
      .sort({ distributionDate: -1 })
      .limit(10)
      .populate('beneficiary', 'name')
      .populate('distributedBy', 'name');

    // Top distributors
    const topDistributors = await AidLog.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: '$distributedBy',
          count: { $sum: 1 },
          totalValue: { $sum: '$totalValue' }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    // Populate distributor details
    await AidLog.populate(topDistributors, {
      path: '_id',
      select: 'name email organization'
    });

    res.json({
      success: true,
      stats: stats[0] || {},
      byType,
      recentDistributions,
      topDistributors
    });

  } catch (error) {
    console.error('Get aid stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching aid statistics',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/aid/log/:id
 * @desc    Get single aid log details
 * @access  Private
 */
exports.getLogById = async (req, res) => {
  try {
    const aidLog = await AidLog.findById(req.params.id)
      .populate('beneficiary')
      .populate('distributedBy', 'name email organization')
      .populate('ledgerEntry');

    if (!aidLog) {
      return res.status(404).json({
        success: false,
        message: 'Aid log not found'
      });
    }

    res.json({
      success: true,
      aidLog
    });

  } catch (error) {
    console.error('Get aid log error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching aid log',
      error: error.message
    });
  }
};

/**
 * @route   PUT /api/aid/log/:id/cancel
 * @desc    Cancel/dispute aid distribution
 * @access  Private (Admin)
 */
exports.cancelDistribution = endpoint(req => transaction(async () => {
  const log = await AidLog.findById(req.params.id);
  if (!log) reject(404, 'Aid log not found');
  if (log.status !== 'completed') reject(409, 'Distribution is not completed');
  const reason = req.body.reason?.trim();
  if (!reason) reject(400, 'Cancellation reason required');
  if (log.trackingId) {
    const delivery = await Delivery.findOne({ trackingId: log.trackingId });
    if (delivery) await delivery.updateStatus('CANCELLED', null, 'Distribution cancelled', req.user.id);
  }
  log.status = 'cancelled';
  log.statusReason = reason;
  await log.save();
  const beneficiary = await Beneficiary.findById(log.beneficiary);
  if (!beneficiary) reject(409, 'Missing beneficiary');
  const previous = await AidLog.findOne({ beneficiary: beneficiary.id, status: 'completed' }).sort('-distributionDate');
  beneficiary.aidCount = Math.max(0, beneficiary.aidCount - 1);
  beneficiary.aidReceived = !!previous;
  beneficiary.lastAidDate = previous?.distributionDate;
  await beneficiary.updateVulnerabilityScore();
  for (const item of log.items) {
    if (!item.resourceId) continue;
    const stock = await Resource.findById(item.resourceId);
    if (!stock || stock.distributedQuantity < item.quantity) reject(409, 'Stock reconciliation needed');
    stock.distributedQuantity -= item.quantity;
    await stock.save();
  }
  await Ledger.addBlock('system_event', { aidLogId: log._id, status: 'cancelled', reason }, req.user.id, 'Distribution cancelled');
  return { success: true, aidLog: log };
}), 200);
