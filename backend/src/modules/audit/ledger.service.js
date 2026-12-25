const { validateSearch } = require('./ledger.validator');
const { AppError } = require('../../shared/errors');
const Ledger = require('./Ledger.model');

exports.getAll = async (input) => {
  const { transactionType, page = 1, limit = 50, startDate, endDate } = input.query;

  // Build query
  const query = {};
  if (transactionType) query.transactionType = transactionType;

  if (startDate || endDate) {
    query.timestamp = {};
    if (startDate) query.timestamp.$gte = new Date(startDate);
    if (endDate) query.timestamp.$lte = new Date(endDate);
  }

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);

  // Get entries
  const entries = await Ledger.find(query)
    .populate('createdBy', 'name email organization')
    .sort({ blockNumber: -1 })
    .skip(skip)
    .limit(parseInt(limit));

  const total = await Ledger.countDocuments(query);

  // Get latest block info
  const latestBlock = await Ledger.getLatestBlock();

  return {
    success: true,
    count: entries.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    latestBlock: latestBlock?.blockNumber || 0,
    entries: entries.map((e) => e.getSummary())
  };
};

exports.getById = async (input) => {
  const entry = await Ledger.findById(input.params.id)
    .populate('createdBy', 'name email organization')
    .populate('verifiedBy', 'name email');

  if (!entry) {
    throw new AppError(404, 'Ledger entry not found');
  }

  // Verify this specific block
  const verification = await entry.verify();

  return {
    success: true,
    entry,
    verification
  };
};

exports.verifyChain = async (input) => {
  const startTime = Date.now();

  // Verify entire chain
  const result = await Ledger.verifyChain();

  const endTime = Date.now();
  const verificationTime = endTime - startTime;

  return {
    success: true,
    ...result,
    verificationTime: `${verificationTime}ms`
  };
};

exports.verifyBlock = async (input) => {
  const { blockNumber } = input.params;

  const block = await Ledger.findOne({ blockNumber: parseInt(blockNumber) });

  if (!block) {
    throw new AppError(404, 'Block not found');
  }

  const verification = await block.verify();

  return {
    success: true,
    blockNumber: block.blockNumber,
    hash: block.hash,
    verification
  };
};

exports.search = async (input) => {
  const { query, limit = 50 } = validateSearch(input.query);
  const results = await Ledger.search(query, parseInt(limit));

  return {
    success: true,
    count: results.length,
    results: results.map((e) => e.getSummary())
  };
};

exports.getByType = async (input) => {
  const { type } = input.params;
  const { limit = 50 } = input.query;

  const entries = await Ledger.getByType(type, parseInt(limit));

  return {
    success: true,
    transactionType: type,
    count: entries.length,
    entries: entries.map((e) => ({
      ...e.toObject(),
      summary: e.getSummary()
    }))
  };
};

exports.getStats = async (input) => {
  // Total blocks
  const totalBlocks = await Ledger.countDocuments();

  // Latest block
  const latestBlock = await Ledger.getLatestBlock();

  // Genesis block
  const genesisBlock = await Ledger.getGenesisBlock();

  // By transaction type
  const byType = await Ledger.aggregate([
    {
      $group: {
        _id: '$transactionType',
        count: { $sum: 1 }
      }
    },
    { $sort: { count: -1 } }
  ]);

  // Recent activity (last 24 hours)
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentCount = await Ledger.countDocuments({
    timestamp: { $gte: yesterday }
  });

  // Verification stats
  const verificationStats = await Ledger.aggregate([
    {
      $group: {
        _id: '$verified',
        count: { $sum: 1 }
      }
    }
  ]);

  return {
    success: true,
    stats: {
      totalBlocks,
      latestBlockNumber: latestBlock?.blockNumber || 0,
      genesisTimestamp: genesisBlock?.timestamp,
      recentBlocks24h: recentCount,
      byType,
      verificationStats
    }
  };
};

exports.initializeLedger = async (input) => {
  // Check if genesis block exists
  const existing = await Ledger.getGenesisBlock();

  if (existing) {
    throw new AppError(400, {
      success: false,
      message: 'Ledger already initialized',
      genesisBlock: existing
    });
  }

  // Create genesis block
  const genesisBlock = await Ledger.createGenesisBlock();

  return {
    success: true,
    message: 'Ledger initialized successfully',
    genesisBlock
  };
};
