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
const { deduplicateBeneficiary } = require('../utils/dedupe');
const { saveFaceImage } = require('../utils/saveFaceImage');
const { generateFaceEmbedding } = require('../utils/biometric');
/**
 * @route   POST /api/beneficiaries
 * @desc    Register new beneficiary with duplicate checking
 * @access  Private (Field Worker, NGO, Admin)
 */
exports.register = async (req, res) => {
  try {
    console.log('[REGISTER] Received request:', JSON.stringify(req.body, null, 2));

    // ========================================
    // DUPLICATE CHECK - BEFORE ANYTHING ELSE
    // ========================================
    
    // Check 1: National ID duplicate
    if (req.body.nationalId) {
      const existingByNationalId = await Beneficiary.findOne({
        nationalId: req.body.nationalId,
        status: { $ne: 'duplicate' }
      });

      if (existingByNationalId) {
        console.log('[REGISTER] DUPLICATE: National ID already exists');
        return res.status(409).json({
          success: false,
          message: `Duplicate beneficiary found: National ID ${req.body.nationalId} is already registered`,
          duplicateId: existingByNationalId._id,
          duplicate: {
            id: existingByNationalId._id,
            name: existingByNationalId.name,
            nationalId: existingByNationalId.nationalId,
            registrationDate: existingByNationalId.registrationDate
          }
        });
      }
    }

    // Check 2: Name + Phone combination
    if (req.body.name && req.body.phone) {
      const existingByNamePhone = await Beneficiary.findOne({
        name: new RegExp(`^${req.body.name}$`, 'i'),
        phone: req.body.phone,
        status: { $ne: 'duplicate' }
      });

      if (existingByNamePhone) {
        console.log('[REGISTER] DUPLICATE: Name and phone combination already exists');
        return res.status(409).json({
          success: false,
          message: `Duplicate beneficiary found: ${req.body.name} with phone ${req.body.phone} is already registered`,
          duplicateId: existingByNamePhone._id,
          duplicate: {
            id: existingByNamePhone._id,
            name: existingByNamePhone.name,
            phone: existingByNamePhone.phone,
            registrationDate: existingByNamePhone.registrationDate
          }
        });
      }
    }

    // Check 3: Advanced deduplication (name similarity + location)
    const beneficiaryData = {
      ...req.body,
      registeredBy: req.user.id,
      registrationDate: new Date()
    };

    const faceImageBase64 = req.body.biometric?.faceImageData;
    delete beneficiaryData.biometric;

    // Handle GPS coordinates
    if (req.body.latitude && req.body.longitude) {
      beneficiaryData.location = {
        type: 'Point',
        coordinates: [
          parseFloat(req.body.longitude),
          parseFloat(req.body.latitude)
        ]
      };
    }

    const possibleDuplicate = await deduplicateBeneficiary(beneficiaryData);

    if (possibleDuplicate) {
      console.log('[REGISTER] DUPLICATE: Similar beneficiary found by dedupe logic');
      return res.status(409).json({
        success: false,
        message: 'Possible duplicate beneficiary found. This person may already be registered.',
        duplicateId: possibleDuplicate._id,
        duplicate: {
          id: possibleDuplicate._id,
          name: possibleDuplicate.name,
          nationalId: possibleDuplicate.nationalId,
          phone: possibleDuplicate.phone,
          address: possibleDuplicate.address,
          registrationDate: possibleDuplicate.registrationDate
        }
      });
    }

    // ========================================
    // BIOMETRIC: Process Face Embedding & Duplicate Match BEFORE Saving
    // ========================================
    const strongThreshold = parseFloat(process.env.FACE_MATCH_STRONG || '0.45');
    const weakThreshold = parseFloat(process.env.FACE_MATCH_WEAK || '0.58');

    let extractedEmbedding = null;
    let faceStatus = 'none';
    let duplicateReview = undefined;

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
          } else if (bestMatch && minDistance < weakThreshold) {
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
    const beneficiary = await Beneficiary.create(beneficiaryData);

    // Save image to disk if provided
    if (faceImageBase64) {
      try {
        const filePath = saveFaceImage(faceImageBase64, beneficiary._id);
        beneficiary.biometric = {
          faceImagePath: filePath || undefined,
          faceEmbedding: extractedEmbedding || undefined,
          capturedAt: new Date(),
          capturedBy: req.user.id
        };
        await beneficiary.save();
        console.log('[REGISTER] ✅ Face image and biometric record updated on beneficiary');
      } catch (saveImgErr) {
        console.log('[REGISTER] ⚠️ Image save to disk failed (non-critical):', saveImgErr.message);
      }
    }

    // ========================================
    // Ledger entry
    // ========================================
    try {
      await Ledger.addBlock(
        'beneficiary_registration',
        {
          beneficiaryId: beneficiary._id,
          name: beneficiary.name,
          registeredBy: req.user.id,
          timestamp: new Date()
        },
        req.user.id,
        `Beneficiary registered: ${beneficiary.name}`
      );
    } catch (ledgerError) {
      console.log('[REGISTER] Ledger error (non-critical):', ledgerError.message);
    }

    // ========================================
    // Send response
    // ========================================
    console.log('[REGISTER] SUCCESS: Beneficiary created with ID:', beneficiary._id);
    
    const responsePayload = {
      success: true,
      message: duplicateReview?.status === 'pending'
        ? 'Beneficiary registered with pending review: strong face match with existing beneficiary'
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

    res.status(201).json(responsePayload);

  } catch (error) {
    console.error('[REGISTER] Error:', error);
    res.status(500).json({
      success: false,
      message: 'Error registering beneficiary',
      error: error.message
    });
  }
};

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

    // Build query
    const query = {};
    
    if (status) query.status = status;
    if (verified !== undefined) query.verified = verified === 'true';
    if (district) query['address.district'] = district;
    
    // Search by name or nationalId
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { nationalId: { $regex: search, $options: 'i' } }
      ];
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Execute query
    const beneficiaries = await Beneficiary.find(query)
      .populate('registeredBy', 'name email')
      .sort({ registrationDate: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Get total count
    const total = await Beneficiary.countDocuments(query);

    res.json({
      success: true,
      count: beneficiaries.length,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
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
exports.update = async (req, res) => {
  try {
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

    // Handle location update
    if (req.body.latitude && req.body.longitude) {
      updates.location = {
        type: 'Point',
        coordinates: [parseFloat(req.body.longitude), parseFloat(req.body.latitude)]
      };
    }

    const beneficiary = await Beneficiary.findByIdAndUpdate(
      req.params.id,
      updates,
      {
        new: true,
        runValidators: true
      }
    );

    if (!beneficiary) {
      return res.status(404).json({
        success: false,
        message: 'Beneficiary not found'
      });
    }

    res.json({
      success: true,
      message: 'Beneficiary updated successfully',
      beneficiary
    });

  } catch (error) {
    console.error('Update beneficiary error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating beneficiary',
      error: error.message
    });
  }
};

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

/**
 * @route   DELETE /api/beneficiaries/:id
 * @desc    Delete beneficiary (soft delete - mark as invalid)
 * @access  Private (Admin only)
 */
exports.deleteBeneficiary = async (req, res) => {
  try {
    const beneficiary = await Beneficiary.findByIdAndUpdate(
      req.params.id,
      { status: 'invalid' },
      { new: true }
    );

    if (!beneficiary) {
      return res.status(404).json({
        success: false,
        message: 'Beneficiary not found'
      });
    }

    res.json({
      success: true,
      message: 'Beneficiary deleted successfully'
    });

  } catch (error) {
    console.error('Delete beneficiary error:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting beneficiary',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/beneficiaries/stats/overview
 * @desc    Get beneficiary statistics
 * @access  Private
 */
exports.getStats = async (req, res) => {
  try {
    // Total counts by status
    const statusCounts = await Beneficiary.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    // Verification stats
    const verificationStats = await Beneficiary.aggregate([
      {
        $group: {
          _id: '$verified',
          count: { $sum: 1 }
        }
      }
    ]);

    // Aid received stats
    const aidStats = await Beneficiary.aggregate([
      {
        $group: {
          _id: '$aidReceived',
          count: { $sum: 1 },
          totalAidCount: { $sum: '$aidCount' }
        }
      }
    ]);

    // By district
    const districtCounts = await Beneficiary.aggregate([
      {
        $group: {
          _id: '$address.district',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    // Priority distribution
    const priorityCounts = await Beneficiary.aggregate([
      {
        $project: {
          priority: {
            $cond: [
              { $gt: [{ $size: { $ifNull: ['$needs', []] } }, 0] },
              { $arrayElemAt: ['$needs.priority', 0] },
              'none'
            ]
          }
        }
      },
      {
        $group: {
          _id: '$priority',
          count: { $sum: 1 }
        }
      }
    ]);

    res.json({
      success: true,
      stats: {
        byStatus: statusCounts,
        byVerification: verificationStats,
        byAidReceived: aidStats,
        byDistrict: districtCounts,
        byPriority: priorityCounts,
        total: await Beneficiary.countDocuments()
      }
    });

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
      status: 'active'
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
    .sort({ 'needs.priority': -1 })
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
exports.resolveReview = async (req, res) => {
  try {
    const { decision, note } = req.body;

    if (!['cleared', 'duplicate'].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid decision. Must be "cleared" or "duplicate"'
      });
    }

    if (!note || typeof note !== 'string' || note.trim().length < 10) {
      return res.status(400).json({
        success: false,
        message: 'Review note is required and must be at least 10 characters long'
      });
    }

    const beneficiary = await Beneficiary.findById(req.params.id);
    if (!beneficiary) {
      return res.status(404).json({
        success: false,
        message: 'Beneficiary not found'
      });
    }

    // Return 409 if status is not pending or possible
    const currentStatus = beneficiary.duplicateReview?.status;
    if (!['pending', 'possible'].includes(currentStatus)) {
      return res.status(409).json({
        success: false,
        message: `Cannot resolve review: status is currently "${currentStatus}", expected "pending" or "possible"`
      });
    }

    const matchedId = beneficiary.duplicateReview?.matchedBeneficiaryId;

    // Update duplicateReview fields only
    beneficiary.duplicateReview.status = decision;
    beneficiary.duplicateReview.reviewedBy = req.user.id;
    beneficiary.duplicateReview.reviewedAt = new Date();
    beneficiary.duplicateReview.reviewNote = note.trim();

    await beneficiary.save();

    // Write one ledger block of type duplicate_review_resolved
    // (Must NOT contain face images or embeddings)
    let ledgerEntry = null;
    try {
      ledgerEntry = await Ledger.addBlock(
        'duplicate_review_resolved',
        {
          beneficiaryId: beneficiary._id,
          matchedBeneficiaryId: matchedId || null,
          decision,
          reviewedBy: req.user.id,
          timestamp: new Date()
        },
        req.user.id,
        `Duplicate review for ${beneficiary.name} resolved as ${decision} by ${req.user.name || req.user.email}`
      );
    } catch (ledgerErr) {
      console.error('Ledger error on duplicate review resolve:', ledgerErr);
    }

    res.json({
      success: true,
      message: `Duplicate review resolved as ${decision}`,
      beneficiary: {
        _id: beneficiary._id,
        name: beneficiary.name,
        duplicateReview: beneficiary.duplicateReview
      },
      ledgerHash: ledgerEntry?.hash
    });
  } catch (error) {
    console.error('Resolve review error:', error);
    res.status(500).json({
      success: false,
      message: 'Error resolving duplicate review',
      error: error.message
    });
  }
};