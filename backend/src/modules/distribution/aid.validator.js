const { z, identifier, validate } = require('../../shared/validation');
const handover = z.looseObject({ beneficiaryId: identifier, items: z.array(z.unknown()).min(1) });
const items = z.array(z.looseObject({ resourceId: identifier, quantity: z.number().positive() }));
exports.validateHandover = (body) => {
  validate(handover, body, 'Beneficiary ID and items are required');
  validate(items, body.items, 'Invalid stock item');
};
