const Resource = require('./Resource.model');
const { reject } = require('../../shared/errors');

// The distribution service owns the transaction for both stock and aid history.
exports.issue = async (beneficiaryId, items) => {
  const issued = [];
  for (const item of items) {
    const resource = await Resource.findById(item.resourceId);
    if (!resource) reject(404, 'Resource not found');
    await resource.recordDistribution(item.quantity, beneficiaryId);
    issued.push({
      resourceId: resource._id,
      itemType: resource.type,
      itemName: resource.name,
      quantity: item.quantity,
      unit: resource.unit,
      estimatedValue: resource.unitValue
    });
  }

  // Eligibility covers a whole handover, so do not strand uncollected reservations.
  const remaining = await Resource.find({ 'reservations.beneficiary': beneficiaryId });
  for (const resource of remaining) {
    resource.releaseHousehold(beneficiaryId);
    await resource.save();
  }
  return issued;
};
exports.reverse = async (items) => {
  for (const item of items) {
    if (!item.resourceId) continue;
    const stock = await Resource.findById(item.resourceId);
    if (!stock || stock.distributedQuantity < item.quantity) reject(409, 'Stock reconciliation needed');
    stock.distributedQuantity -= item.quantity;
    await stock.save();
  }
};
