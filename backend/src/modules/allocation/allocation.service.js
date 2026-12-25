const { validateAllocation } = require('./allocation.validator');
const Beneficiary = require('../households/Beneficiary.model');
const Resource = require('../inventory/Resource.model');
const { reject, transaction } = require('../../shared/database/relief');
const Ledger = require('../audit/Ledger.model');

exports.matchSupplies = async (input) => {
  const { district, needType } = input.query;

  // Build beneficiary query
  const beneficiaryQuery = {
    status: 'active',
    needs: { $exists: true, $ne: [] }
  };

  if (district) beneficiaryQuery['address.district'] = district;
  if (needType) beneficiaryQuery['needs.type'] = needType;

  // Get beneficiaries with needs
  const beneficiaries = await Beneficiary.find(beneficiaryQuery).sort({
    vulnerabilityScore: -1,
    registrationDate: 1
  });

  // Aggregate needs
  const aggregatedNeeds = {};

  beneficiaries.forEach((beneficiary) => {
    if (
      !beneficiary.isEligibleForAid() ||
      ['pending', 'duplicate'].includes(beneficiary.duplicateReview?.status)
    )
      return;
    beneficiary.needs.forEach((need) => {
      if (needType && need.type !== needType) return;
      const key = need.type;
      if (!aggregatedNeeds[key]) {
        aggregatedNeeds[key] = {
          type: key,
          totalQuantity: 0,
          beneficiaries: [],
          criticalCount: 0,
          highCount: 0
        };
      }

      aggregatedNeeds[key].totalQuantity += need.quantity || 1;
      aggregatedNeeds[key].beneficiaries.push({
        id: beneficiary._id,
        name: beneficiary.name,
        quantity: need.quantity || 1,
        priority: need.priority
      });

      if (need.priority === 'critical') aggregatedNeeds[key].criticalCount++;
      if (need.priority === 'high') aggregatedNeeds[key].highCount++;
    });
  });

  // Get available resources
  const matches = [];

  for (const [needType, needData] of Object.entries(aggregatedNeeds)) {
    const availableResources = await Resource.find({
      type: needType,
      status: { $in: ['available', 'reserved'] },
      condition: { $nin: ['expired', 'damaged'] },
      $or: [{ expiryDate: null }, { expiryDate: { $gt: new Date() } }]
    }).sort({ priority: -1, expiryDate: 1 });

    const totalAvailable = availableResources.reduce((sum, r) => sum + r.availableQuantity, 0);

    const eligibleIds = new Set(needData.beneficiaries.map((b) => String(b.id)));
    const held = availableResources
      .flatMap((r) => r.reservations)
      .filter((r) => eligibleIds.has(String(r.beneficiary)))
      .reduce((sum, r) => sum + r.quantity, 0);
    matches.push({
      reservedForEligible: held,
      needType,
      totalNeeded: needData.totalQuantity,
      totalAvailable,
      gap: needData.totalQuantity - totalAvailable - held,
      criticalBeneficiaries: needData.criticalCount,
      highPriorityBeneficiaries: needData.highCount,
      resources: availableResources.map((r) => ({
        id: r._id,
        name: r.name,
        available: r.availableQuantity,
        location: r.storageLocation
      })),
      beneficiaries: needData.beneficiaries,
      canFulfill: totalAvailable + held >= needData.totalQuantity
    });
  }

  // Sort by criticality
  matches.sort((a, b) => {
    if (b.criticalBeneficiaries !== a.criticalBeneficiaries) {
      return b.criticalBeneficiaries - a.criticalBeneficiaries;
    }
    return b.gap - a.gap;
  });

  return {
    success: true,
    totalBeneficiaries: beneficiaries.length,
    matches
  };
};

exports.allocateResources = (input) =>
  transaction(async () => {
    const { resourceId, beneficiaryIds, quantityPerBeneficiary, release } = validateAllocation(input.body);
    const stock = await Resource.findById(resourceId);
    if (!stock) reject(404, 'Stock not found');
    if (release) {
      for (const id of beneficiaryIds) stock.releaseHousehold(id);
    } else {
      const total = beneficiaryIds.length * quantityPerBeneficiary;
      if (
        stock.status !== 'available' ||
        stock.isExpired ||
        ['damaged', 'expired'].includes(stock.condition) ||
        total > stock.availableQuantity
      )
        reject(409, 'Insufficient usable stock');
      const households = await Beneficiary.find({ _id: { $in: beneficiaryIds } });
      if (households.length !== beneficiaryIds.length) reject(404, 'Household not found');
      for (const person of households) {
        if (
          !person.isEligibleForAid() ||
          ['pending', 'duplicate'].includes(person.duplicateReview?.status) ||
          !person.needs.some((need) => need.type === stock.type) ||
          stock.reservations.some((r) => r.beneficiary.equals(person._id))
        ) {
          reject(409, 'Check eligibility, requested supplies and existing reservations');
        }
        stock.reservations.push({ beneficiary: person._id, quantity: quantityPerBeneficiary });
      }
      stock.reservedQuantity += total;
    }
    await stock.save();
    const action = release ? 'released' : 'reserved';
    await Ledger.addBlock(
      'resource_transfer',
      { resourceId, beneficiaryIds, quantityPerBeneficiary, action },
      input.user.id,
      'Stock ' + action
    );
    return { success: true, allocation: { resourceId, beneficiaries: beneficiaryIds, status: action } };
  });
