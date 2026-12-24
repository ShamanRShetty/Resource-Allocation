const { transaction } = require('../utils/relief');
/**
 * Donation Controller
 * 
 * Handles donor contributions and donation tracking
 */

const Resource = require('../models/Resource');
const Ledger = require('../models/Ledger');
const User = require('../models/User');

/**
 * @route   POST /api/donations/create
 * @desc    Create a new donation (add resources)
 * @access  Private (Donor, Admin)
 */
exports.createDonation = async (req, res) => {
  try {
    const {
      name,
      type,
      subType,
      description,
      quantity,
      unit,
      unitValue,
      currency,
      expiryDate,
      storageLocation,
      notes
    } = req.body;

    // Validate required fields
    if (!name || !type || !quantity || !unit || !unitValue) {
      return res.status(400).json({
        success: false,
        message: 'Name, type, quantity, unit, and unit value are required'
      });
    }

    // Get donor info
    const donor = await User.findById(req.user.id);
    if (!donor) {
      return res.status(404).json({
        success: false,
        message: 'Donor not found'
      });
    }

    // Create resource from donation
    const { resource, ledgerEntry } = await transaction(async () => {
      const resource = await Resource.create({
        name,
        type,
        subType,
        description,
        quantity,
        unit,
        unitValue,
        currency: currency || 'USD',
        donor: req.user.id,
        donorName: donor.name,
        donationBatch: `DONATION-${Date.now()}`,
        donationDate: new Date(),
        receivedDate: new Date(),
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        storageLocation: storageLocation || {
          warehouseId: 'WH001',
          warehouseName: 'Central Warehouse'
        },
        addedBy: req.user.id,
        status: 'available',
        priority: 'medium',
        notes
      });

      // Add to blockchain ledger
      const ledgerEntry = await Ledger.addBlock(
        'donation_received',
        {
          donationId: resource._id,
          donorId: req.user.id,
          donorName: donor.name,
          resourceName: resource.name,
          resourceType: resource.type,
          quantity: resource.quantity,
          unit: resource.unit,
          totalValue: resource.totalValue,
          timestamp: new Date()
        },
        req.user.id,
        `Donation received: ${quantity} ${unit} of ${name} from ${donor.name}`
      );

      return { resource, ledgerEntry };
    });

    res.status(201).json({
      success: true,
      message: 'Donation recorded successfully',
      donation: resource,
      ledgerHash: ledgerEntry.hash,
      ledgerBlock: ledgerEntry.blockNumber
    });

  } catch (error) {
    console.error('Create donation error:', error);
    res.status(500).json({
      success: false,
      message: 'Error recording donation',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/donations/my-donations
 * @desc    Get donor's donation history
 * @access  Private (Donor)
 */
exports.getMyDonations = async (req, res) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    
    // Build query
    const query = { donor: req.user.id };
    if (status) query.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get donations (resources donated by this donor)
    const donations = await Resource.find(query)
      .sort({ donationDate: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('addedBy', 'name email');

    const total = await Resource.countDocuments(query);

    // Calculate summary stats
    const totalValue = donations.reduce((sum, d) => sum + d.totalValue, 0);
    const totalQuantity = donations.reduce((sum, d) => sum + d.quantity, 0);
    const distributedQuantity = donations.reduce((sum, d) => sum + d.distributedQuantity, 0);

    res.json({
      success: true,
      count: donations.length,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      summary: {
        totalValue,
        totalQuantity,
        distributedQuantity,
        distributionRate: totalQuantity > 0 
          ? ((distributedQuantity / totalQuantity) * 100).toFixed(1) + '%'
          : '0%'
      },
      donations
    });

  } catch (error) {
    console.error('Get my donations error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching donations',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/donations/stats
 * @desc    Get donation statistics for donor
 * @access  Private (Donor)
 */
exports.getDonationStats = async (req, res) => {
  try {
    const donorId = req.user.id;

    // Aggregate by type
    const byType = await Resource.aggregate([
      { $match: { donor: donorId } },
      {
        $group: {
          _id: '$type',
          totalQuantity: { $sum: '$quantity' },
          distributedQuantity: { $sum: '$distributedQuantity' },
          totalValue: { $sum: '$totalValue' },
          count: { $sum: 1 }
        }
      },
      { $sort: { totalValue: -1 } }
    ]);

    // Timeline (monthly donations)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const timeline = await Resource.aggregate([
      { 
        $match: { 
          donor: donorId,
          donationDate: { $gte: sixMonthsAgo }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$donationDate' },
            month: { $month: '$donationDate' }
          },
          count: { $sum: 1 },
          totalValue: { $sum: '$totalValue' },
          totalQuantity: { $sum: '$quantity' }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    // Total stats
    const totalDonations = await Resource.countDocuments({ donor: donorId });
    const totalValue = await Resource.aggregate([
      { $match: { donor: donorId } },
      { $group: { _id: null, total: { $sum: '$totalValue' } } }
    ]);

    res.json({
      success: true,
      stats: {
        totalDonations,
        totalValue: totalValue[0]?.total || 0,
        byType,
        timeline
      }
    });

  } catch (error) {
    console.error('Get donation stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching donation statistics',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/donations/:id
 * @desc    Get single donation details
 * @access  Private
 */
exports.getDonationById = async (req, res) => {
  try {
    const donation = await Resource.findById(req.params.id)
      .populate('donor', 'name email organization')
      .populate('addedBy', 'name email');

    if (!donation) {
      return res.status(404).json({
        success: false,
        message: 'Donation not found'
      });
    }

    // Check if user owns this donation (unless admin)
    if (String(donation.donor) !== String(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    res.json({
      success: true,
      donation
    });

  } catch (error) {
    console.error('Get donation error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching donation',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/donations/ledger/my-entries
 * @desc    Get ledger entries for donor's donations
 * @access  Private (Donor)
 */
exports.getMyLedgerEntries = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get ledger entries where donor is the creator
    const entries = await Ledger.find({
      createdBy: req.user.id,
      transactionType: { $in: ['donation_received', 'aid_distribution'] }
    })
      .sort({ blockNumber: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('createdBy', 'name email');

    const total = await Ledger.countDocuments({
      createdBy: req.user.id,
      transactionType: { $in: ['donation_received', 'aid_distribution'] }
    });

    res.json({
      success: true,
      count: entries.length,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      entries
    });

  } catch (error) {
    console.error('Get ledger entries error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching ledger entries',
      error: error.message
    });
  }
};

module.exports = exports;