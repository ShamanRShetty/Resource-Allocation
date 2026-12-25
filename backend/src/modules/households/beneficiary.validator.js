const { z, validate } = require('../../shared/validation');
const registration = z.looseObject({
  name: z
    .string()
    .max(150)
    .refine((value) => Boolean(value.trim()))
});
const identifiers = z.looseObject({
  nationalId: z.string().nullish(),
  phone: z.string().nullish(),
  offlineId: z.string().nullish()
});
exports.validateRegistration = (body) => {
  validate(registration, body, 'Name required');
  validate(identifiers, body, 'Invalid identifier');
};
