const { z } = require('zod');
const { phases } = require('./models');
const { reject } = require('../../shared/errors');
const id = z.string().regex(/^[a-f\d]{24}$/i);
const text = z.string().trim().min(1).max(256);
const count = z.number().int().nonnegative().max(1e9);
const list = z.array(text).max(100);
const date = z.string().date().or(z.string().datetime());
const location = z
  .object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])
  })
  .strict();
const fields = {
  disasters: {
    name: text,
    type: text,
    description: text.optional(),
    severity: z.enum(['low', 'moderate', 'high', 'critical']),
    area: location,
    startDate: date,
    endDate: date.optional(),
    phase: z.enum(phases)
  },
  organizations: {
    name: text,
    type: text,
    location,
    contact: text,
    verificationStatus: z.enum(['pending', 'verified', 'suspended'])
  },
  memberships: {
    organization: id,
    disaster: id,
    user: id,
    role: z.enum(['manager', 'worker', 'observer', ...require('../auth/permissions').memberRoles]),
    access: z.enum(['read', 'write'])
  },
  camps: {
    name: text,
    location,
    capacity: count,
    occupancy: count,
    facilities: list,
    contact: text,
    status: z.enum(['open', 'full', 'closed'])
  },
  households: {
    householdId: text,
    name: text,
    familySize: count.min(1),
    dependents: count,
    location,
    camp: id.optional(),
    verified: z.boolean().optional(),
    vulnerabilityScore: z.number().min(0).max(100).optional()
  },
  members: { household: id, name: text, age: count.max(150), relationship: text, needs: list },
  assessments: {
    household: id,
    assessmentDate: date,
    food: count,
    water: count,
    shelter: count,
    medical: list,
    other: list
  },
  warehouses: { name: text, location, manager: id, status: z.enum(['open', 'closed']) },
  resources: {
    warehouse: id,
    name: text,
    type: text,
    quantity: count,
    unit: text,
    expiryDate: date.optional(),
    minimumStock: count.optional()
  },
  movements: {
    resource: id,
    quantity: count.min(1),
    source: id,
    destination: id,
    movementType: z.enum(['transfer', 'return']),
    timestamp: date
  },
  cases: {
    household: id,
    assistance: list,
    milestones: list,
    status: z.enum(['open', 'in_progress', 'resolved'])
  }
};
function parse(kind, body, patch) {
  let schema = z.object(fields[kind]).strict();
  if (patch) {
    if (kind === 'memberships') schema = schema.pick({ role: true, access: true });
    schema = schema.partial();
  }
  const result = schema.safeParse(body);
  if (!result.success || !Object.keys(result.data).length) reject(400, 'Invalid fields for ' + kind);
  return result.data;
}
module.exports = { id, fields, parse };
