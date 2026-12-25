const { validateDonation } = require('./donation.validator');
const { AppError } = require('../../shared/errors');
const { transaction } = require('../../shared/database/relief');
const Resource = require('../inventory/Resource.model');
const Ledger = require('../audit/Ledger.model');
const User = require('../auth/User.model');

exports.createDonation = async (input) => {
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
  } = validateDonation(input.body);
  // Get donor info
  const donor = await User.findById(input.user.id);
  if (!donor) {
    throw new AppError(404, 'Donor not found');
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
      donor: input.user.id,
      donorName: donor.name,
      donationBatch: `DONATION-${Date.now()}`,
      donationDate: new Date(),
      receivedDate: new Date(),
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      storageLocation: storageLocation || {
        warehouseId: 'WH001',
        warehouseName: 'Central Warehouse'
      },
      addedBy: input.user.id,
      status: 'available',
      priority: 'medium',
      notes
    });

    // Add to blockchain ledger
    const ledgerEntry = await Ledger.addBlock(
      'donation_received',
      {
        donationId: resource._id,
        donorId: input.user.id,
        donorName: donor.name,
        resourceName: resource.name,
        resourceType: resource.type,
        quantity: resource.quantity,
        unit: resource.unit,
        totalValue: resource.totalValue,
        timestamp: new Date()
      },
      input.user.id,
      `Donation received: ${quantity} ${unit} of ${name} from ${donor.name}`
    );

    return { resource, ledgerEntry };
  });

  return {
    success: true,
    message: 'Donation recorded successfully',
    donation: resource,
    ledgerHash: ledgerEntry.hash,
    ledgerBlock: ledgerEntry.blockNumber
  };
};

exports.getMyDonations = async (input) => {
  const { page = 1, limit = 20, status } = input.query;

  // Build query
  const query = { donor: input.user.id };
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

  return {
    success: true,
    count: donations.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    summary: {
      totalValue,
      totalQuantity,
      distributedQuantity,
      distributionRate:
        totalQuantity > 0 ? ((distributedQuantity / totalQuantity) * 100).toFixed(1) + '%' : '0%'
    },
    donations
  };
};

exports.getDonationStats = async (input) => {
  const donorId = input.user.id;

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

  return {
    success: true,
    stats: {
      totalDonations,
      totalValue: totalValue[0]?.total || 0,
      byType,
      timeline
    }
  };
};

exports.getDonationById = async (input) => {
  const donation = await Resource.findById(input.params.id)
    .populate('donor', 'name email organization')
    .populate('addedBy', 'name email');

  if (!donation) {
    throw new AppError(404, 'Donation not found');
  }

  // Check if user owns this donation (unless admin)
  if (String(donation.donor) !== String(input.user.id) && input.user.role !== 'admin') {
    throw new AppError(403, 'Access denied');
  }

  return {
    success: true,
    donation
  };
};

exports.getMyLedgerEntries = async (input) => {
  const { page = 1, limit = 20 } = input.query;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  // Get ledger entries where donor is the creator
  const entries = await Ledger.find({
    createdBy: input.user.id,
    transactionType: { $in: ['donation_received', 'aid_distribution'] }
  })
    .sort({ blockNumber: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .populate('createdBy', 'name email');

  const total = await Ledger.countDocuments({
    createdBy: input.user.id,
    transactionType: { $in: ['donation_received', 'aid_distribution'] }
  });

  return {
    success: true,
    count: entries.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    entries
  };
};
