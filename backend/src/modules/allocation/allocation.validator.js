const { z, identifier, validate } = require('../../shared/validation');
const allocation = z
  .looseObject({
    resourceId: identifier,
    beneficiaryIds: z
      .array(identifier)
      .min(1)
      .refine((ids) => new Set(ids).size === ids.length),
    release: z.boolean().optional(),
    quantityPerBeneficiary: z.unknown().optional()
  })
  .refine(
    ({ release, quantityPerBeneficiary: amount }) => release || (Number.isSafeInteger(amount) && amount > 0)
  );
exports.validateAllocation = (body) =>
  validate(allocation, body, 'Choose unique households and a positive whole quantity');
