/**
 * Beneficiary Controller (FIXED VERSION)
 * 
 * Fixes:
 * 1. Proper duplicate checking on nationalId
 * 2. Better error messages for duplicates
 * 3. More thorough validation
 */

const Beneficiary = require('../models/Beneficiary');
const Ledger = require('../models/Ledger');
const Resource = require('../models/Resource');
const Delivery = require('../models/DeliveryTracking');
const { deduplicateBeneficiary } = require('../utils/dedupe');
const { generateFaceEmbedding } = require('../utils/biometric');
/**
 * @route   POST /api/beneficiaries
 * @desc    Register new beneficiary with duplicate checking
 * @access  Private (Field Worker, NGO, Admin)
 */
const { validCapture, reject, point, transaction, endpoint } = require('../utils/relief');

async function register(req) {

    const fields = ['name','phone','age','gender','familySize','dependents','nationalId',
      'address','needs','losses','notes','medicalConditions','geographicFactors','offlineId'];
    const beneficiaryData = Object.fromEntries(fields.filter(k => req.body[k] != null).map(k => [k, req.body[k]]));
    if (typeof req.body.name !== 'string' || req.body.name.length > 150 || !req.body.name.trim()) reject(400, 'Name required');
    for (const key of ['phone', 'nationalId', 'offlineId']) {
      if (req.body[key] != null && typeof req.body[key] !== 'string') reject(400, 'Invalid identifier');
    }
    if (Number(req.body.dependents) > Number(req.body.familySize || 1)) reject(400, 'Check household size');
    beneficiaryData.registeredBy = req.user.id;
    beneficiaryData.location = point(req.body.latitude, req.body.longitude);
    const faceImageBase64 = req.body.biometric?.faceImageData;

    // Check 1: National ID duplicate
    if (req.body.nationalId) {
      const existingByNationalId = await Beneficiary.findOne({
        nationalId: req.body.nationalId,
        status: { $ne: 'duplicate' }
      });

      if (existingByNationalId) {
        console.log('[REGISTER] DUPLICATE: National ID already exists');
        reject(409, 'This national ID is already registered');
      }
    }

    // Check 2: Name + Phone combination
    if (req.body.name && req.body.phone) {
      const existingByNamePhone = await Beneficiary.findOne({
        name: req.body.name.trim(),
        phone: req.body.phone.trim(),
        status: { $ne: 'duplicate' }
      }).collation({ locale: 'en', strength: 2 });

      if (existingByNamePhone) {
        console.log('[REGISTER] DUPLICATE: Name and phone combination already exists');
        reject(409, 'This name and phone combination is already registered');
      }
    }

    // Check 3: Advanced deduplication (name similarity + location)
    const possibleDuplicate = await deduplicateBeneficiary(beneficiaryData);

    if (possibleDuplicate && req.body.offlineId && possibleDuplicate.offlineId === req.body.offlineId) {
      reject(409, 'Registration already saved');
    }

    // ========================================
    // BIOMETRIC: Process Face Embedding & Duplicate Match BEFORE Saving
    // ========================================
    const strongThreshold = parseFloat(process.env.FACE_MATCH_STRONG || '0.45');
    const weakThreshold = parseFloat(process.env.FACE_MATCH_WEAK || '0.58');

    let extractedEmbedding = null;
    let faceStatus = 'none';
    // Similar names in one district merit human review, not an automatic exclusion.
    let duplicateReview = possibleDuplicate ? {
      status: 'pending', matchedBeneficiaryId: possibleDuplicate._id, flaggedAt: new Date()
    } : undefined;

    if (faceImageBase64 && !validCapture(faceImageBase64)) reject(400, 'Invalid face capture');
    if (faceImageBase64) {
      try {
        console.log('[REGISTER] Extracting face embedding before save...');
        extractedEmbedding = await generateFaceEmbedding(faceImageBase64);
        if (extractedEmbedding && extractedEmbedding.length === 128) {
          faceStatus = 'enrolled';

          // Compare with all stored embeddings
          const storedBeneficiaries = await Beneficiary.find({
            'biometric.faceEmbedding': { $exists: true, $ne: [] },
            status: { $ne: 'duplicate' }
          }).select('_id name biometric.faceEmbedding');

          let bestMatch = null;
          let minDistance = Infinity;

          for (const existing of storedBeneficiaries) {
            const existingEmb = existing.biometric?.faceEmbedding;
            if (existingEmb && existingEmb.length === 128) {
              let sumSquares = 0;
              for (let i = 0; i < 128; i++) {
                const diff = extractedEmbedding[i] - existingEmb[i];
                sumSquares += diff * diff;
              }
              const dist = Math.sqrt(sumSquares);
              if (dist < minDistance) {
                minDistance = dist;
                bestMatch = existing;
              }
            }
          }

          if (bestMatch && minDistance < strongThreshold) {
            console.log(`[REGISTER] ⚠️ Strong face match detected with ${bestMatch.name} (distance: ${minDistance.toFixed(3)})`);
            duplicateReview = {
              status: 'pending',
              matchedBeneficiaryId: bestMatch._id,
              distance: parseFloat(minDistance.toFixed(3)),
              flaggedAt: new Date()
            };
          } else if (!duplicateReview && bestMatch && minDistance < weakThreshold) {
            console.log(`[REGISTER] ℹ️ Weak face match detected with ${bestMatch.name} (distance: ${minDistance.toFixed(3)})`);
            duplicateReview = {
              status: 'possible',
              matchedBeneficiaryId: bestMatch._id,
              distance: parseFloat(minDistance.toFixed(3)),
              flaggedAt: new Date()
            };
          }
        } else {
          faceStatus = 'no_face_detected';
        }
      } catch (embErr) {
        console.log('[REGISTER] ⚠️ Face detection/embedding error:', embErr.message);
        faceStatus = 'no_face_detected';
      }
    }

    beneficiaryData.faceStatus = faceStatus;
    if (duplicateReview) {
      beneficiaryData.duplicateReview = duplicateReview;
    }

    // ========================================
    // PROCEED WITH CREATION (NEVER REJECT FACE MATCH)
    // ========================================
    console.log('[REGISTER] Creating beneficiary record...');
    if (faceImageBase64 && faceStatus !== 'enrolled') reject(400, 'No usable face detected. Retake or remove the photo.');
    if (extractedEmbedding) {
      beneficiaryData.biometric = { faceEmbedding: extractedEmbedding, capturedAt: new Date(), capturedBy: req.user.id };
    }
    const beneficiary = await transaction(async () => {
      const record = new Beneficiary(beneficiaryData);
      await record.updateVulnerabilityScore();
      await Ledger.addBlock('beneficiary_registration', {
        beneficiaryId: record._id, registeredBy: req.user.id, timestamp: new Date()
      }, req.user.id, 'Household registered');
      return record;
    });

    const responsePayload = {
      success: true,
      message: duplicateReview?.status === 'pending'
        ? 'Beneficiary registered with pending review: possible identity match'
        : duplicateReview?.status === 'possible'
        ? 'Beneficiary registered with possible match flagged for review'
        : 'Beneficiary registered successfully',
      beneficiary
    };

    if (duplicateReview) {
      responsePayload.needsReview = true;
      responsePayload.reviewStatus = duplicateReview.status;
      responsePayload.matchedBeneficiaryId = duplicateReview.matchedBeneficiaryId;
      responsePayload.distance = duplicateReview.distance;
    }

    return responsePayload;
}
exports.registerRecord = register;
exports.register = endpoint(register);

/**
 * @route   GET /api/beneficiaries
 * @desc    Get all beneficiaries with filters
 * @access  Private
 */
exports.getAll = async (req, res) => {
  try {
    const {
      status,
      verified,
      district,
      priority,
      search,
      page = 1,
      limit = 50
    } = req.query;

    const pageNumber = Number(page);
    const pageSize = Number(limit);
    if (!Number.isSafeInteger(pageNumber) || pageNumber < 1 ||
        !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 500 ||
        !Number.isSafeInteger(pageNumber * pageSize)) {
      return res.status(400).json({ message: 'Use a positive page and a limit from 1 to 500' });
    }
    if (status !== undefined && !Beneficiary.schema.path('status').enumValues.includes(status)) {
      return res.status(400).json({ message: 'Unknown household status' });
    }
    const query = !status || status === 'active' ? Beneficiary.activeFilter() : { status };
    if (verified !== undefined) query.verified = verified === 'true';
    if (district) query['address.district'] = district;
    
    // Search by name or nationalId
    if (search) {
      const literal = RegExp.escape(String(search).slice(0, 100));
      query.$or = [
        { name: { $regex: literal, $options: 'i' } },
        { nationalId: { $regex: literal, $options: 'i' } }
      ];
    }

    // Pagination
    const skip = (pageNumber - 1) * pageSize;

    // Execute query
    const beneficiaries = await Beneficiary.find(query)
      .populate('registeredBy', 'name email')
      .sort({ registrationDate: -1, _id: -1 })
      .skip(skip)
      .limit(pageSize);

    // Get total count
    const total = await Beneficiary.countDocuments(query);

    res.json({
      success: true,
      count: beneficiaries.length,
      total,
      page: pageNumber,
      pages: Math.ceil(total / pageSize),
      beneficiaries
    });

  } catch (error) {
    console.error('Get beneficiaries error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching beneficiaries',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/beneficiaries/:id
 * @desc    Get single beneficiary by ID
 * @access  Private
 */
exports.getById = async (req, res) => {
  try {
    const beneficiary = await Beneficiary.findById(req.params.id)
      .populate('registeredBy', 'name email organization')
      .populate('verifiedBy', 'name email');

    if (!beneficiary) {
      return res.status(404).json({
        success: false,
        message: 'Beneficiary not found'
      });
    }

    res.json({
      success: true,
      beneficiary
    });

  } catch (error) {
    console.error('Get beneficiary error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching beneficiary',
      error: error.message
    });
  }
};

/**
 * @route   PUT /api/beneficiaries/:id
 * @desc    Update beneficiary information
 * @access  Private (Field Worker, NGO, Admin)
 */
exports.update = endpoint(req => transaction(async () => {
  if ('status' in req.body && req.user.role !== 'admin') reject(403, 'Only admins can change household status');
  if ('status' in req.body && !['active', 'relocated', 'deceased'].includes(req.body.status)) {
    reject(400, 'Use a valid household status or the separate review and archive actions');
  }
  // Fields that can be updated
  const allowedUpdates = [
    'name', 'age', 'gender', 'phone', 'familySize', 'dependents',
    'address', 'needs', 'notes', 'status'
  ];

  // Filter request body to only allowed fields
  const updates = {};
  Object.keys(req.body).forEach(key => {
    if (allowedUpdates.includes(key)) {
      updates[key] = req.body[key];
    }
  });

  if (req.body.latitude != null || req.body.longitude != null) {
    updates.location = point(req.body.latitude, req.body.longitude);
  }
  const beneficiary = await Beneficiary.findById(req.params.id);
  if (!beneficiary) reject(404, 'Beneficiary not found');
  if (updates.status && updates.status !== 'active') await checkOpenWork(beneficiary.id);
  beneficiary.set(updates);
  await beneficiary.updateVulnerabilityScore();
  return { success: true, message: 'Beneficiary updated successfully', beneficiary };
}), 200);

/**
 * @route   PUT /api/beneficiaries/:id/verify
 * @desc    Verify beneficiary identity
 * @access  Private (NGO, Admin)
 */
exports.verify = async (req, res) => {
  try {
    const beneficiary = await Beneficiary.findById(req.params.id);

    if (!beneficiary) {
      return res.status(404).json({
        success: false,
        message: 'Beneficiary not found'
      });
    }

    beneficiary.verified = true;
    beneficiary.verifiedBy = req.user.id;
    beneficiary.verifiedAt = new Date();
    
    await beneficiary.save();

    res.json({
      success: true,
      message: 'Beneficiary verified successfully',
      beneficiary
    });

  } catch (error) {
    console.error('Verify beneficiary error:', error);
    res.status(500).json({
      success: false,
      message: 'Error verifying beneficiary',
      error: error.message
    });
  }
};

async function checkOpenWork(id) {
  if (await Resource.exists({ 'reservations.beneficiary': id })) {
    reject(409, 'Release reserved stock before closing this household');
  }
  if (await Delivery.exists({ beneficiary: id, status: { $in: ['PACKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'] } })) {
    reject(409, 'Complete or cancel active shipments before closing this household');
  }
}

/**
 * @route   DELETE /api/beneficiaries/:id
 * @desc    Delete beneficiary (soft delete - mark as invalid)
 * @access  Private (Admin only)
 */
exports.deleteBeneficiary = endpoint(req => transaction(async () => {
  const household = await Beneficiary.findById(req.params.id).select('status');
  if (!household) reject(404, 'Beneficiary not found');
  if (household.status !== 'invalid') {
    await checkOpenWork(household.id);
    await Beneficiary.updateOne({ _id: household.id }, { $set: { status: 'invalid' } });
    await Ledger.addBlock('system_event', {
      beneficiaryId: household.id, previousStatus: household.status, status: 'invalid'
    }, req.user.id, 'Household archived');
  }
  return { success: true, message: 'Beneficiary archived' };
}), 200);

/**
 * @route   GET /api/beneficiaries/stats/overview
 * @desc    Get beneficiary statistics
 * @access  Private
 */
exports.getStats = async (req, res) => {
  try {
    const [stats] = await Beneficiary.aggregate([
      { $match: Beneficiary.activeFilter() },
      { $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byVerification: [{ $group: { _id: '$verified', count: { $sum: 1 } } }],
        byAidReceived: [{ $group: {
          _id: '$aidReceived', count: { $sum: 1 }, totalAidCount: { $sum: '$aidCount' }
        } }],
        byDistrict: [
          { $group: { _id: '$address.district', count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
          { $limit: 10 }
        ],
        byPriority: [{ $group: { _id: '$priorityLevel', count: { $sum: 1 } } }]
      } }
    ]);
    stats.total = stats.byStatus[0]?.count ?? 0;
    res.json({ success: true, stats });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching statistics',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/beneficiaries/nearby/:lat/:lng
 * @desc    Find beneficiaries near a location
 * @access  Private
 */
exports.searchNearby = async (req, res) => {
  try {
    const { lat, lng } = req.params;
    const { maxDistance = 5000, limit = 50 } = req.query;

    const beneficiaries = await Beneficiary.find({
      location: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(lng), parseFloat(lat)]
          },
          $maxDistance: parseInt(maxDistance)
        }
      },
      ...Beneficiary.activeFilter()
    })
    .limit(parseInt(limit))
    .populate('registeredBy', 'name');

    res.json({
      success: true,
      count: beneficiaries.length,
      center: { lat: parseFloat(lat), lng: parseFloat(lng) },
      maxDistance: parseInt(maxDistance),
      beneficiaries
    });

  } catch (error) {
    console.error('Search nearby error:', error);
    res.status(500).json({
      success: false,
      message: 'Error searching nearby beneficiaries',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/beneficiaries/eligible/aid
 * @desc    Get beneficiaries eligible for aid
 * @access  Private
 */
exports.getEligibleForAid = async (req, res) => {
  try {
    const beneficiaries = await Beneficiary.find({
      status: 'active',
      'duplicateReview.status': { $nin: ['duplicate', 'pending'] },
      $or: [
        { aidReceived: false },
        {
          $expr: {
            $gte: [
              { $subtract: [new Date(), '$lastAidDate'] },
              7 * 24 * 60 * 60 * 1000
            ]
          }
        }
      ]
    })
    .sort({ vulnerabilityScore: -1, registrationDate: 1 })
    .limit(100)
    .populate('registeredBy', 'name');

    res.json({
      success: true,
      count: beneficiaries.length,
      beneficiaries
    });

  } catch (error) {
    console.error('Get eligible error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching eligible beneficiaries',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/beneficiaries/reviews
 * @desc    Get all beneficiaries pending or possible duplicate review
 * @access  Private (NGO, Admin)
 */
exports.getReviews = async (req, res) => {
  try {
    const beneficiaries = await Beneficiary.find({
      status: 'active',
      'duplicateReview.status': { $in: ['pending', 'possible'] }
    })
    .populate('duplicateReview.matchedBeneficiaryId', 'name phone address biometric.faceImagePath nationalId')
    .populate('registeredBy', 'name email organization')
    .sort({ 'duplicateReview.flaggedAt': -1 });

    const reviews = beneficiaries.map(b => {
      const matched = b.duplicateReview?.matchedBeneficiaryId;
      return {
        _id: b._id,
        name: b.name,
        phone: b.phone,
        nationalId: b.nationalId,
        address: b.address,
        faceImagePath: b.biometric?.faceImagePath,
        flaggedAt: b.duplicateReview?.flaggedAt,
        status: b.duplicateReview?.status,
        distance: b.duplicateReview?.distance,
        matchedBeneficiary: matched ? {
          _id: matched._id,
          name: matched.name,
          phone: matched.phone,
          district: matched.address?.district,
          nationalId: matched.nationalId,
          faceImagePath: matched.biometric?.faceImagePath
        } : null,
        registeredBy: b.registeredBy ? {
          name: b.registeredBy.name,
          email: b.registeredBy.email
        } : null
      };
    });

    res.json({
      success: true,
      count: reviews.length,
      reviews
    });
  } catch (error) {
    console.error('Get reviews error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching duplicate reviews',
      error: error.message
    });
  }
};

/**
 * @route   PUT /api/beneficiaries/:id/review
 * @desc    Resolve a duplicate review (cleared or duplicate)
 * @access  Private (NGO, Admin)
 */
exports.resolveReview = endpoint(req => transaction(async () => {
  const { decision, note } = req.body;
  if (!['cleared', 'duplicate'].includes(decision)) reject(400, 'Invalid review decision');
  if (typeof note !== 'string' || note.trim().length < 10) reject(400, 'Provide a review note of at least 10 characters');

  const beneficiary = await Beneficiary.findById(req.params.id);
  if (!beneficiary) reject(404, 'Beneficiary not found');
  if (beneficiary.status !== 'active' || !['pending', 'possible'].includes(beneficiary.duplicateReview?.status)) {
    reject(409, 'This household is no longer awaiting review');
  }

  const reviewedAt = new Date();
  Object.assign(beneficiary.duplicateReview, {
    status: decision, reviewedBy: req.user.id, reviewedAt, reviewNote: note.trim()
  });
  if (decision === 'duplicate') {
    await checkOpenWork(beneficiary.id);
    beneficiary.status = 'duplicate';
  }
  await beneficiary.save();
  const entry = await Ledger.addBlock('duplicate_review_resolved', {
    beneficiaryId: beneficiary._id,
    matchedBeneficiaryId: beneficiary.duplicateReview.matchedBeneficiaryId || null,
    decision,
    reviewedBy: req.user.id,
    timestamp: reviewedAt
  }, req.user.id, 'Duplicate review resolved as ' + decision);

  return {
    success: true,
    message: 'Duplicate review resolved as ' + decision,
    beneficiary: { _id: beneficiary._id, name: beneficiary.name, duplicateReview: beneficiary.duplicateReview },
    ledgerHash: entry.hash
  };
}), 200);
