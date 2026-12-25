const { validateAddition } = require('./stock.validator');
const { AppError } = require('../../shared/errors');
const Resource = require('./Resource.model');

exports.getInventory = async (input) => {
  // Get inventory summary by type
  const summary = await Resource.getInventorySummary();

  // Get low stock items
  const lowStock = await Resource.find({
    $expr: {
      $lte: [
        { $subtract: ['$quantity', { $add: ['$reservedQuantity', '$distributedQuantity'] }] },
        '$minimumStock'
      ]
    },
    status: { $ne: 'depleted' }
  }).limit(20);

  // Get expiring soon items (next 30 days)
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + 30);

  const expiringSoon = await Resource.find({
    expiryDate: {
      $gte: new Date(),
      $lte: expiryDate
    }
  }).sort({ expiryDate: 1 });

  return {
    success: true,
    summary,
    lowStock,
    expiringSoon
  };
};

exports.createResource = async (input) => {
  const resourceData = {
    ...input.body,
    addedBy: input.user.id
  };

  // Handle location
  if (input.body.latitude && input.body.longitude) {
    resourceData.location = {
      type: 'Point',
      coordinates: [parseFloat(input.body.longitude), parseFloat(input.body.latitude)]
    };
  }

  const resource = await Resource.create(resourceData);

  return {
    success: true,
    message: 'Resource added successfully',
    resource
  };
};

exports.listResources = async (input) => {
  const { type, status, search, page = 1, limit = 50 } = input.query;

  const query = {};
  if (type) query.type = type;
  if (status === 'usable') query.status = { $in: ['available', 'reserved'] };
  else if (status) query.status = status;
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } }
    ];
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const resources = await Resource.find(query)
    .populate('donor', 'name organization')
    .populate('addedBy', 'name')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));

  const total = await Resource.countDocuments(query);

  return {
    success: true,
    count: resources.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    resources
  };
};

exports.getResource = async (input) => {
  const resource = await Resource.findById(input.params.id)
    .populate('donor', 'name email organization')
    .populate('addedBy', 'name email');

  if (!resource) {
    throw new AppError(404, 'Resource not found');
  }

  return {
    success: true,
    resource
  };
};

exports.updateResource = async (input) => {
  const updates = {
    ...input.body,
    lastUpdatedBy: input.user.id
  };

  // Handle location update
  if (input.body.latitude && input.body.longitude) {
    updates.location = {
      type: 'Point',
      coordinates: [parseFloat(input.body.longitude), parseFloat(input.body.latitude)]
    };
  }

  const resource = await Resource.findByIdAndUpdate(input.params.id, updates, {
    new: true,
    runValidators: true
  });

  if (!resource) {
    throw new AppError(404, 'Resource not found');
  }

  return {
    success: true,
    message: 'Resource updated successfully',
    resource
  };
};

exports.addStock = async (input) => {
  const { quantity, unitValue } = validateAddition(input.body);
  const resource = await Resource.findById(input.params.id);

  if (!resource) {
    throw new AppError(404, 'Resource not found');
  }

  await resource.addStock(quantity, unitValue);

  return {
    success: true,
    message: `Added ${quantity} ${resource.unit} to ${resource.name}`,
    resource
  };
};
