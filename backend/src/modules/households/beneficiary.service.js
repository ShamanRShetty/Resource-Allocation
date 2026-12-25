const { faceThresholds } = require('../../config/environment.cts');
const { validateRegistration } = require('./beneficiary.validator');
const { AppError } = require('../../shared/errors');
const Beneficiary = require('./Beneficiary.model');
const Ledger = require('../audit/Ledger.model');
const Resource = require('../inventory/Resource.model');
const Delivery = require('../logistics/DeliveryTracking.model');
const { deduplicateBeneficiary } = require('./dedupe');
const { generateFaceEmbedding } = require('../../shared/utilities/biometric');
const { validCapture, reject, point, transaction } = require('../../shared/database/relief');
async function register(input) {
  validateRegistration(input.body);

  const fields = [
    'name',
    'phone',
    'age',
    'gender',
    'familySize',
    'dependents',
    'nationalId',
    'address',
    'needs',
    'losses',
    'notes',
    'medicalConditions',
    'geographicFactors',
    'offlineId'
  ];
  const beneficiaryData = Object.fromEntries(
    fields.filter((k) => input.body[k] != null).map((k) => [k, input.body[k]])
  );
  if (Number(input.body.dependents) > Number(input.body.familySize || 1)) reject(400, 'Check household size');
  beneficiaryData.registeredBy = input.user.id;
  beneficiaryData.location = point(input.body.latitude, input.body.longitude);
  const faceImageBase64 = input.body.biometric?.faceImageData;

  // Check 1: National ID duplicate
  if (input.body.nationalId) {
    const existingByNationalId = await Beneficiary.findOne({
      nationalId: input.body.nationalId,
      status: { $ne: 'duplicate' }
    });

    if (existingByNationalId) {
      reject(409, 'This national ID is already registered');
    }
  }

  // Check 2: Name + Phone combination
  if (input.body.name && input.body.phone) {
    const existingByNamePhone = await Beneficiary.findOne({
      name: input.body.name.trim(),
      phone: input.body.phone.trim(),
      status: { $ne: 'duplicate' }
    }).collation({ locale: 'en', strength: 2 });

    if (existingByNamePhone) {
      reject(409, 'This name and phone combination is already registered');
    }
  }

  // Check 3: Advanced deduplication (name similarity + location)
  const possibleDuplicate = await deduplicateBeneficiary(beneficiaryData);

  if (possibleDuplicate && input.body.offlineId && possibleDuplicate.offlineId === input.body.offlineId) {
    reject(409, 'Registration already saved');
  }

  // ========================================
  // BIOMETRIC: Process Face Embedding & Duplicate Match BEFORE Saving
  // ========================================
  const { strongThreshold, weakThreshold } = faceThresholds();

  let extractedEmbedding = null;
  let faceStatus = 'none';
  // Similar names in one district merit human review, not an automatic exclusion.
  let duplicateReview = possibleDuplicate
    ? {
        status: 'pending',
        matchedBeneficiaryId: possibleDuplicate._id,
        flaggedAt: new Date()
      }
    : undefined;

  if (faceImageBase64 && !validCapture(faceImageBase64)) reject(400, 'Invalid face capture');
  if (faceImageBase64) {
    try {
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
          duplicateReview = {
            status: 'pending',
            matchedBeneficiaryId: bestMatch._id,
            distance: parseFloat(minDistance.toFixed(3)),
            flaggedAt: new Date()
          };
        } else if (!duplicateReview && bestMatch && minDistance < weakThreshold) {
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
    } catch {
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

  if (faceImageBase64 && faceStatus !== 'enrolled')
    reject(400, 'No usable face detected. Retake or remove the photo.');
  if (extractedEmbedding) {
    beneficiaryData.biometric = {
      faceEmbedding: extractedEmbedding,
      capturedAt: new Date(),
      capturedBy: input.user.id
    };
  }
  const beneficiary = await transaction(async () => {
    const record = new Beneficiary(beneficiaryData);
    await record.updateVulnerabilityScore();
    await Ledger.addBlock(
      'beneficiary_registration',
      {
        beneficiaryId: record._id,
        registeredBy: input.user.id,
        timestamp: new Date()
      },
      input.user.id,
      'Household registered'
    );
    return record;
  });

  const responsePayload = {
    success: true,
    message:
      duplicateReview?.status === 'pending'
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
async function checkOpenWork(id) {
  if (await Resource.exists({ 'reservations.beneficiary': id })) {
    reject(409, 'Release reserved stock before closing this household');
  }
  if (
    await Delivery.exists({ beneficiary: id, status: { $in: ['PACKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'] } })
  ) {
    reject(409, 'Complete or cancel active shipments before closing this household');
  }
}

exports.register = register;

exports.getAll = async (input) => {
  const { status, verified, district, search, page = 1, limit = 50 } = input.query;

  const pageNumber = Number(page);
  const pageSize = Number(limit);
  if (
    !Number.isSafeInteger(pageNumber) ||
    pageNumber < 1 ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 500 ||
    !Number.isSafeInteger(pageNumber * pageSize)
  ) {
    throw new AppError(400, { message: 'Use a positive page and a limit from 1 to 500' });
  }
  if (status !== undefined && !Beneficiary.schema.path('status').enumValues.includes(status)) {
    throw new AppError(400, { message: 'Unknown household status' });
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

  return {
    success: true,
    count: beneficiaries.length,
    total,
    page: pageNumber,
    pages: Math.ceil(total / pageSize),
    beneficiaries
  };
};

exports.getById = async (input) => {
  const beneficiary = await Beneficiary.findById(input.params.id)
    .populate('registeredBy', 'name email organization')
    .populate('verifiedBy', 'name email');

  if (!beneficiary) {
    throw new AppError(404, 'Beneficiary not found');
  }

  return {
    success: true,
    beneficiary
  };
};

exports.update = (input) =>
  transaction(async () => {
    if ('status' in input.body && input.user.role !== 'admin')
      reject(403, 'Only admins can change household status');
    if ('status' in input.body && !['active', 'relocated', 'deceased'].includes(input.body.status)) {
      reject(400, 'Use a valid household status or the separate review and archive actions');
    }
    // Fields that can be updated
    const allowedUpdates = [
      'name',
      'age',
      'gender',
      'phone',
      'familySize',
      'dependents',
      'address',
      'needs',
      'notes',
      'status'
    ];

    // Filter request body to only allowed fields
    const updates = {};
    Object.keys(input.body).forEach((key) => {
      if (allowedUpdates.includes(key)) {
        updates[key] = input.body[key];
      }
    });

    if (input.body.latitude != null || input.body.longitude != null) {
      updates.location = point(input.body.latitude, input.body.longitude);
    }
    const beneficiary = await Beneficiary.findById(input.params.id);
    if (!beneficiary) reject(404, 'Beneficiary not found');
    if (updates.status && updates.status !== 'active') await checkOpenWork(beneficiary.id);
    beneficiary.set(updates);
    await beneficiary.updateVulnerabilityScore();
    return { success: true, message: 'Beneficiary updated successfully', beneficiary };
  });

exports.verify = async (input) => {
  const beneficiary = await Beneficiary.findById(input.params.id);

  if (!beneficiary) {
    throw new AppError(404, 'Beneficiary not found');
  }

  beneficiary.verified = true;
  beneficiary.verifiedBy = input.user.id;
  beneficiary.verifiedAt = new Date();

  await beneficiary.save();

  return {
    success: true,
    message: 'Beneficiary verified successfully',
    beneficiary
  };
};

exports.deleteBeneficiary = (input) =>
  transaction(async () => {
    const household = await Beneficiary.findById(input.params.id).select('status');
    if (!household) reject(404, 'Beneficiary not found');
    if (household.status !== 'invalid') {
      await checkOpenWork(household.id);
      await Beneficiary.updateOne({ _id: household.id }, { $set: { status: 'invalid' } });
      await Ledger.addBlock(
        'system_event',
        {
          beneficiaryId: household.id,
          previousStatus: household.status,
          status: 'invalid'
        },
        input.user.id,
        'Household archived'
      );
    }
    return { success: true, message: 'Beneficiary archived' };
  });

exports.getStats = async (input) => {
  const [stats] = await Beneficiary.aggregate([
    { $match: Beneficiary.activeFilter() },
    {
      $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byVerification: [{ $group: { _id: '$verified', count: { $sum: 1 } } }],
        byAidReceived: [
          {
            $group: {
              _id: '$aidReceived',
              count: { $sum: 1 },
              totalAidCount: { $sum: '$aidCount' }
            }
          }
        ],
        byDistrict: [
          { $group: { _id: '$address.district', count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
          { $limit: 10 }
        ],
        byPriority: [{ $group: { _id: '$priorityLevel', count: { $sum: 1 } } }]
      }
    }
  ]);
  stats.total = stats.byStatus[0]?.count ?? 0;
  return { success: true, stats };
};

exports.searchNearby = async (input) => {
  const { lat, lng } = input.params;
  const { maxDistance = 5000, limit = 50 } = input.query;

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

  return {
    success: true,
    count: beneficiaries.length,
    center: { lat: parseFloat(lat), lng: parseFloat(lng) },
    maxDistance: parseInt(maxDistance),
    beneficiaries
  };
};

exports.getEligibleForAid = async (input) => {
  const beneficiaries = await Beneficiary.find({
    status: 'active',
    'duplicateReview.status': { $nin: ['duplicate', 'pending'] },
    $or: [
      { aidReceived: false },
      {
        $expr: {
          $gte: [{ $subtract: [new Date(), '$lastAidDate'] }, 7 * 24 * 60 * 60 * 1000]
        }
      }
    ]
  })
    .sort({ vulnerabilityScore: -1, registrationDate: 1 })
    .limit(100)
    .populate('registeredBy', 'name');

  return {
    success: true,
    count: beneficiaries.length,
    beneficiaries
  };
};

exports.getReviews = async (input) => {
  const beneficiaries = await Beneficiary.find({
    status: 'active',
    'duplicateReview.status': { $in: ['pending', 'possible'] }
  })
    .populate('duplicateReview.matchedBeneficiaryId', 'name phone address biometric.faceImagePath nationalId')
    .populate('registeredBy', 'name email organization')
    .sort({ 'duplicateReview.flaggedAt': -1 });

  const reviews = beneficiaries.map((b) => {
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
      matchedBeneficiary: matched
        ? {
            _id: matched._id,
            name: matched.name,
            phone: matched.phone,
            district: matched.address?.district,
            nationalId: matched.nationalId,
            faceImagePath: matched.biometric?.faceImagePath
          }
        : null,
      registeredBy: b.registeredBy
        ? {
            name: b.registeredBy.name,
            email: b.registeredBy.email
          }
        : null
    };
  });

  return {
    success: true,
    count: reviews.length,
    reviews
  };
};

exports.resolveReview = (input) =>
  transaction(async () => {
    const { decision, note } = input.body;
    if (!['cleared', 'duplicate'].includes(decision)) reject(400, 'Invalid review decision');
    if (typeof note !== 'string' || note.trim().length < 10)
      reject(400, 'Provide a review note of at least 10 characters');

    const beneficiary = await Beneficiary.findById(input.params.id);
    if (!beneficiary) reject(404, 'Beneficiary not found');
    if (
      beneficiary.status !== 'active' ||
      !['pending', 'possible'].includes(beneficiary.duplicateReview?.status)
    ) {
      reject(409, 'This household is no longer awaiting review');
    }

    const reviewedAt = new Date();
    Object.assign(beneficiary.duplicateReview, {
      status: decision,
      reviewedBy: input.user.id,
      reviewedAt,
      reviewNote: note.trim()
    });
    if (decision === 'duplicate') {
      await checkOpenWork(beneficiary.id);
      beneficiary.status = 'duplicate';
    }
    await beneficiary.save();
    const entry = await Ledger.addBlock(
      'duplicate_review_resolved',
      {
        beneficiaryId: beneficiary._id,
        matchedBeneficiaryId: beneficiary.duplicateReview.matchedBeneficiaryId || null,
        decision,
        reviewedBy: input.user.id,
        timestamp: reviewedAt
      },
      input.user.id,
      'Duplicate review resolved as ' + decision
    );

    return {
      success: true,
      message: 'Duplicate review resolved as ' + decision,
      beneficiary: {
        _id: beneficiary._id,
        name: beneficiary.name,
        duplicateReview: beneficiary.duplicateReview
      },
      ledgerHash: entry.hash
    };
  });
