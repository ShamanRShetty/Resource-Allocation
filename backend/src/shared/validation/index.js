const { z } = require('zod');
const { AppError } = require('../errors');

// Keep optional legacy fields. Never send Zod input values or raw errors back to a client.
function validate(schema, data, message) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.')).filter(Boolean);
    throw new AppError(400, { message, fields });
  }
  return result.data;
}

const identifier = z.string().min(1);
const nonBlank = z.string().refine((value) => Boolean(value.trim()));
module.exports = { z, validate, identifier, nonBlank };
