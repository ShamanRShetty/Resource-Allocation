const { z, validate } = require('../../shared/validation');
// Form submissions may provide numeric strings. Do not coerce booleans or objects.
const positiveAmount = z.union([z.number(), z.string()]).pipe(z.coerce.number().positive());
const addition = z.looseObject({ quantity: positiveAmount });
exports.positiveAmount = positiveAmount;
exports.validateAddition = (body) => validate(addition, body, 'Valid quantity is required');
