const { z, validate, nonBlank } = require('../../shared/validation');
const { positiveAmount } = require('../inventory/stock.validator');
const donation = z.looseObject({
  name: nonBlank,
  type: nonBlank,
  quantity: positiveAmount,
  unit: nonBlank,
  unitValue: positiveAmount
});
exports.validateDonation = (body) =>
  validate(donation, body, 'Name, type, quantity, unit, and unit value are required');
