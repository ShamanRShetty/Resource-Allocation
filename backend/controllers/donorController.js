/**
 * Donor Controller
 * 
 * Provides transparency features for donors.
 */

const Resource = require('../models/Resource');
const AidLog = require('../models/AidLog');
const Ledger = require('../models/Ledger');
const Beneficiary = require('../models/Beneficiary');

/**
 * @route   GET /api/donor/stats
 * @desc    Get donor's contribution statistics
 * @access  Private (Donor)
 */
exports.getDonorStats = async (req, res) => {
  try {
    const donorId = req.user.id;

    const resources = await Resource.find({ donor: donorId });
    
    const totalValue = resources.reduce((sum, r) => sum + r.totalValue, 0);
    const totalQuantity = resources.reduce((sum, r) => sum + r.quantity, 0);
    const distributedQuantity = resources.reduce((sum, r) => sum + r.distributedQuantity, 0);

    const byType = await Resource.aggregate([
      { $match: { donor: donorId } },
      {
        $group: {
          _id: '$type',
          totalQuantity: { $sum: '$quantity' },
          distributedQuantity: { $sum: '$distributedQuantity' },
          totalValue: { $sum: '$totalValue' }
        }
      },
      { $sort: { totalValue: -1 } }
    ]);

    const ids = resources.map(resource => resource._id);
    const query = { 'items.resourceId': { $in: ids }, status: 'completed' };
    const aidLogs = await AidLog.find(query).select('items transactionHash distributionDate ledgerEntry trackingId')
      .populate('ledgerEntry', 'blockNumber hash timestamp').sort('-distributionDate').limit(50);
    const uniqueBeneficiaries = await AidLog.distinct('beneficiary', query);
    const owned = new Set(ids.map(String));

    const recentDonations = await Resource.find({ donor: donorId })
      .sort({ donationDate: -1 })
      .limit(10);

    res.json({
      success: true,
      stats: {
        totalValue,
        totalQuantity,
        distributedQuantity,
        distributionRate: totalQuantity > 0 ? (distributedQuantity / totalQuantity * 100).toFixed(2) + '%' : '0%',
        beneficiariesHelped: uniqueBeneficiaries.length,
        resourcesProvided: resources.length,
        byType
      },
      recentAidDistributions: aidLogs.map(log => ({
        distributionDate: log.distributionDate, trackingId: log.trackingId, transactionHash: log.transactionHash,
        ledgerEntry: log.ledgerEntry, items: log.items.filter(i => owned.has(String(i.resourceId)))
      })),
      recentDonations
    });

  } catch (error) {
    console.error('Get donor stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching donor statistics',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/donor/track/:resourceId
 * @desc    Track where a specific resource donation went
 * @access  Private (Donor)
 */
exports.trackDonation = async (req, res) => {
  try {
    const { resourceId } = req.params;

    const resource = await Resource.findById(resourceId);

    if (!resource) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found'
      });
    }

    if (resource.donor?.toString() !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this resource'
      });
    }

    const aidLogs = await AidLog.find({
      status: 'completed', 'items.resourceId': resourceId
    })
    .populate('beneficiary', 'address.district')
    .populate('distributedBy', 'name organization')
    .populate('ledgerEntry')
    .sort({ distributionDate: -1 });

    let totalDistributed = 0;
    const distributions = [];

    aidLogs.forEach(log => {
      log.items.forEach(item => {
        if (item.resourceId?.toString() === resourceId) {
          totalDistributed += item.quantity;
          distributions.push({
            beneficiary: log.beneficiary,
            quantity: item.quantity,
            date: log.distributionDate,
            distributor: log.distributedBy,
            verified: log.verificationMethod !== 'none',
            blockchainHash: log.transactionHash
          });
        }
      });
    });

    res.json({
      success: true,
      resource: {
        id: resource._id,
        name: resource.name,
        type: resource.type,
        totalQuantity: resource.quantity,
        distributedQuantity: totalDistributed,
        remainingQuantity: resource.availableQuantity
      },
      distributions,
      beneficiariesReached: distributions.length,
      blockchainVerifiable: distributions.every(d => d.blockchainHash)
    });

  } catch (error) {
    console.error('Track donation error:', error);
    res.status(500).json({
      success: false,
      message: 'Error tracking donation',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/donor/impact
 * @desc    Get impact report for donor
 * @access  Private (Donor)
 */
exports.getImpact = async (req, res) => {
  try {
    const donorId = req.user.id;
    const { startDate, endDate } = req.query;

    const dateQuery = {};
    if (startDate) dateQuery.$gte = new Date(startDate);
    if (endDate) dateQuery.$lte = new Date(endDate);

    const ids = await Resource.distinct('_id', { donor: donorId });
    const owned = new Set(ids.map(String));
    const aidQuery = { status: 'completed', 'items.resourceId': { $in: ids } };
    if (Object.keys(dateQuery).length > 0) {
      aidQuery.distributionDate = dateQuery;
    }

    const aidLogs = await AidLog.find(aidQuery)
      .populate('beneficiary');

    const uniqueBeneficiaries = new Set();
    const districtsReached = new Set();
    let totalFamiliesHelped = 0;
    let totalValue = 0;
    
    const itemTypeDistribution = {};

    aidLogs.forEach(log => {
      uniqueBeneficiaries.add(log.beneficiary?._id?.toString());
      
      if (log.beneficiary?.address?.district) {
        districtsReached.add(log.beneficiary.address.district);
      }

      totalFamiliesHelped += log.beneficiary?.familySize || 1;


      log.items.forEach(item => {
        if (!owned.has(String(item.resourceId))) return;
        totalValue += item.quantity * (item.estimatedValue || 0);
        if (!itemTypeDistribution[item.itemType]) {
          itemTypeDistribution[item.itemType] = {
            count: 0,
            totalQuantity: 0
          };
        }
        itemTypeDistribution[item.itemType].count++;
        itemTypeDistribution[item.itemType].totalQuantity += item.quantity;
      });
    });

    const geographicData = await AidLog.aggregate([
      { $match: aidQuery },
      { $set: { totalValue: { $sum: { $map: {
        input: { $filter: { input: '$items', as: 'item', cond: { $in: ['$$item.resourceId', ids] } } },
        as: 'item', in: { $multiply: ['$$item.quantity', '$$item.estimatedValue'] }
      } } } } },
      {
        $lookup: {
          from: 'beneficiaries',
          localField: 'beneficiary',
          foreignField: '_id',
          as: 'beneficiaryData'
        }
      },
      { $unwind: '$beneficiaryData' },
      {
        $group: {
          _id: '$beneficiaryData.address.district',
          count: { $sum: 1 },
          totalValue: { $sum: '$totalValue' }
        }
      },
      { $sort: { count: -1 } }
    ]);

    const timeline = await AidLog.aggregate([
      { $match: aidQuery },
      { $set: { totalValue: { $sum: { $map: {
        input: { $filter: { input: '$items', as: 'item', cond: { $in: ['$$item.resourceId', ids] } } },
        as: 'item', in: { $multiply: ['$$item.quantity', '$$item.estimatedValue'] }
      } } } } },
      {
        $group: {
          _id: {
            year: { $year: '$distributionDate' },
            month: { $month: '$distributionDate' }
          },
          count: { $sum: 1 },
          totalValue: { $sum: '$totalValue' }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    res.json({
      success: true,
      impact: {
        beneficiariesReached: uniqueBeneficiaries.size,
        familyMembersHelped: totalFamiliesHelped,
        districtsReached: districtsReached.size,
        totalValueDistributed: totalValue,
        totalDistributions: aidLogs.length,
        itemTypeDistribution,
        geographicDistribution: geographicData,
        timeline
      },
      dateRange: {
        start: startDate || 'Beginning',
        end: endDate || 'Present'
      }
    });

  } catch (error) {
    console.error('Get impact error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching impact report',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/donor/verify/:transactionHash
 * @desc    Verify specific aid transaction on blockchain
 * @access  Public
 */
exports.verifyTransaction = async (req, res) => {
  try {
    const { transactionHash } = req.params;

    const aidLog = await AidLog.findOne({ transactionHash })
      .populate('beneficiary', 'address.district')
      .populate('distributedBy', 'name organization')
      .populate('ledgerEntry');

    if (!aidLog) {
      return res.status(404).json({
        success: false,
        message: 'Transaction not found'
      });
    }

    const ledgerEntry = aidLog.ledgerEntry;
    let blockchainVerification = null;

    if (ledgerEntry) {
      blockchainVerification = await ledgerEntry.verify();
    }

    res.json({
      success: true,
      transaction: {
        hash: transactionHash,
        items: aidLog.items,
        totalValue: aidLog.totalValue,
        date: aidLog.distributionDate,

        organization: aidLog.distributedBy?.organization,
        verificationMethod: aidLog.verificationMethod,
        status: aidLog.status
      },
      blockchain: {
        blockNumber: ledgerEntry?.blockNumber,
        hash: ledgerEntry?.hash,
        previousHash: ledgerEntry?.previousHash,
        timestamp: ledgerEntry?.timestamp,
        verification: blockchainVerification
      },
      verified: Boolean(blockchainVerification?.valid && ledgerEntry.hash === transactionHash &&
        ledgerEntry.transactionType === 'aid_distribution' &&
        String(ledgerEntry.data.aidLogId) === aidLog.id &&
        String(ledgerEntry.data.beneficiaryId) === String(aidLog.beneficiary?._id) &&
        ledgerEntry.data.totalValue === aidLog.totalValue &&
        ledgerEntry.data.items?.length === aidLog.items.length &&
        aidLog.items.every((item, i) => {
          const issued = ledgerEntry.data.items[i];
          return issued.type === item.itemType && issued.quantity === item.quantity &&
            (!issued.resourceId || String(issued.resourceId) === String(item.resourceId));
        }) && aidLog.status === 'completed')
    });

  } catch (error) {
    console.error('Verify transaction error:', error);
    res.status(500).json({
      success: false,
      message: 'Error verifying transaction',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/donor/supply-chain
 * @desc    View complete supply chain for donor's contributions
 * @access  Private (Donor)
 */
exports.getSupplyChain = async (req, res) => {
  try {
    const donorId = req.user.id;

    const resources = await Resource.find({ donor: donorId })
      .sort({ donationDate: -1 });

    const supplyChain = [];

    for (const resource of resources) {
      const distributions = await AidLog.find({
        status: 'completed', 'items.resourceId': resource._id
      })
      .populate('beneficiary', 'address.district')
      .populate('distributedBy', 'name')
      .select('distributionDate items beneficiary distributedBy distributionSite');

      supplyChain.push({
        resource: {
          id: resource._id,
          name: resource.name,
          type: resource.type,
          quantity: resource.quantity,
          donationDate: resource.donationDate,
          storageLocation: resource.storageLocation
        },
        journey: [
          {
            stage: 'Donation Received',
            date: resource.receivedDate,
            location: resource.storageLocation?.warehouseName || 'Central Warehouse'
          },
          ...distributions.map(dist => ({
            stage: 'Distributed',
            date: dist.distributionDate,
            location: dist.distributionSite || dist.beneficiary?.address?.district,

            distributor: dist.distributedBy?.name,
            quantity: dist.items.find(i => i.resourceId?.toString() === resource._id.toString())?.quantity
          }))
        ],
        status: resource.status,
        remainingQuantity: resource.availableQuantity
      });
    }

    res.json({
      success: true,
      count: supplyChain.length,
      supplyChain
    });

  } catch (error) {
    console.error('Get supply chain error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching supply chain',
      error: error.message
    });
  }
};