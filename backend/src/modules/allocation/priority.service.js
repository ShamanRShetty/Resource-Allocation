const log = require('../../shared/utilities/logger');
const { AppError } = require('../../shared/errors');
const VulnerabilityService = require('./vulnerabilityService');
const Beneficiary = require('../households/Beneficiary.model');

exports.dashboard = async (input) => {
  // Get priority distribution
  const distribution = await VulnerabilityService.getPriorityDistribution();

  // Get urgent cases
  const urgent = await VulnerabilityService.getUrgentCases();

  // Get recent escalations (beneficiaries updated in last 24h with HIGH/CRITICAL)
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentEscalations = await Beneficiary.find({
    ...Beneficiary.activeFilter(),
    priorityLevel: { $in: ['CRITICAL', 'HIGH'] },
    lastScoreUpdate: { $gte: yesterday }
  })
    .sort({ lastScoreUpdate: -1 })
    .limit(20)
    .select('name vulnerabilityScore priorityLevel priorityColor estimatedDelivery lastScoreUpdate location');

  // Get overdue deliveries
  const now = new Date();
  const overdue = await Beneficiary.countDocuments({
    ...Beneficiary.activeFilter(),
    estimatedDelivery: { $lt: now },
    aidReceived: false
  });

  return {
    success: true,
    distribution,
    urgent: urgent.slice(0, 10), // Top 10 urgent
    recentEscalations,
    overdue,
    lastUpdate: new Date()
  };
};

exports.byLevel = async (input) => {
  const { level } = input.params;
  const { limit = 100, page = 1 } = input.query;

  const validLevels = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
  if (!validLevels.includes(level)) {
    throw new AppError(400, 'Invalid priority level');
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const beneficiaries = await Beneficiary.find({
    ...Beneficiary.activeFilter(),
    priorityLevel: level
  })
    .sort({ vulnerabilityScore: -1, estimatedDelivery: 1 })
    .skip(skip)
    .limit(parseInt(limit))
    .populate('registeredBy', 'name email')
    .select('-biometric.faceEmbedding');

  const total = await Beneficiary.countDocuments({
    ...Beneficiary.activeFilter(),
    priorityLevel: level
  });

  return {
    success: true,
    level,
    count: beneficiaries.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    beneficiaries
  };
};

exports.update = async (input) => {
  const result = await VulnerabilityService.updateBeneficiaryScore(input.params.id);

  if (!result.success) {
    throw new AppError(400, result);
  }

  return {
    success: true,
    message: 'Score updated successfully',
    ...result
  };
};

exports.updateAll = async (input) => {
  // Run async - don't wait for completion
  VulnerabilityService.updateAllScores().catch(() => log('scores.refresh_failed', {}, 'error'));
  return {
    success: true,
    message: 'Bulk update started in background'
  };
};

exports.mapData = async (input) => {
  const { priorityLevel, bounds } = input.query;

  const query = {
    ...Beneficiary.activeFilter(),
    'location.coordinates': { $exists: true, $ne: [0, 0] }
  };

  if (priorityLevel) {
    query.priorityLevel = priorityLevel;
  }

  // If bounds provided, filter by geographic area
  if (bounds) {
    const [minLng, minLat, maxLng, maxLat] = bounds.split(',').map(parseFloat);
    query.location = {
      $geoWithin: {
        $box: [
          [minLng, minLat],
          [maxLng, maxLat]
        ]
      }
    };
  }

  const beneficiaries = await Beneficiary.find(query)
    .select('name location priorityLevel priorityColor vulnerabilityScore estimatedDelivery address')
    .limit(1000); // Limit for performance

  return {
    success: true,
    count: beneficiaries.length,
    beneficiaries
  };
};

exports.stats = async (input) => {
  const distribution = await VulnerabilityService.getPriorityDistribution();

  // Score distribution histogram
  const scoreHistogram = await Beneficiary.aggregate([
    { $match: Beneficiary.activeFilter() },
    {
      $bucket: {
        groupBy: '$vulnerabilityScore',
        boundaries: [0, 20, 40, 60, 80, 100],
        default: 'Other',
        output: {
          count: { $sum: 1 },
          avgScore: { $avg: '$vulnerabilityScore' }
        }
      }
    }
  ]);

  // Timeline: deliveries due in next 7 days
  const timeline = [];
  for (let i = 0; i < 7; i++) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    startOfDay.setDate(startOfDay.getDate() + i);

    const endOfDay = new Date(startOfDay);
    endOfDay.setHours(23, 59, 59, 999);

    const count = await Beneficiary.countDocuments({
      ...Beneficiary.activeFilter(),
      estimatedDelivery: {
        $gte: startOfDay,
        $lte: endOfDay
      }
    });

    timeline.push({
      date: startOfDay.toISOString().split('T')[0],
      count
    });
  }

  return {
    success: true,
    distribution,
    scoreHistogram,
    timeline
  };
};
