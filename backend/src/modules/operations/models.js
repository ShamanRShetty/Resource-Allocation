const { Schema, model } = require('mongoose');
const Beneficiary = require('../households/Beneficiary.model');
const Resource = require('../inventory/Resource.model');
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true });
const point = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true },
    coordinates: {
      type: [Number],
      validate: (v) => v.length === 2 && Math.abs(v[0]) <= 180 && Math.abs(v[1]) <= 90
    }
  },
  { _id: false }
);
const phases = ['Preparedness', 'Response', 'Stabilization', 'Recovery', 'Closed'];
const scope = { organization: ref('Organization'), disaster: ref('Disaster') };
function entity(name, fields, { base, global, unique, geo, lookup } = {}) {
  const schema = base ? base.schema.clone() : new Schema({}, { timestamps: true });
  schema.add({ ...(!global && scope), ...fields, archivedAt: Date, revision: { type: Number, default: 0 } });
  const prefix = global ? {} : { organization: 1, disaster: 1 };
  schema.index({ ...prefix, archivedAt: 1, createdAt: -1 });
  if (unique)
    schema.index({ ...prefix, [unique]: 1 }, { unique: true, partialFilterExpression: { archivedAt: null } });
  if (lookup) schema.index({ ...prefix, [lookup]: 1, createdAt: -1 });
  if (geo) schema.index({ [geo]: '2dsphere' });
  if (name === 'Household') {
    for (const key of ['identity', 'cardToken', 'registrationKey']) {
      schema.index({ [key]: 1 }, { unique: true, sparse: true });
    }
    for (const key of ['nameKey', 'phone', 'verified'])
      schema.index({ ...prefix, archivedAt: 1, [key]: 1, _id: -1 });
  }
  return model(name, schema);
}
const models = {
  disasters: entity(
    'Disaster',
    {
      name: String,
      type: String,
      description: String,
      severity: String,
      area: point,
      startDate: Date,
      endDate: Date,
      status: String,
      phase: { type: String, enum: phases }
    },
    { global: true, geo: 'area' }
  ),
  organizations: entity(
    'Organization',
    { name: String, type: String, contact: String, verificationStatus: String, location: point },
    { global: true, geo: 'location', unique: 'name' }
  ),
  memberships: entity(
    'Membership',
    { user: ref('User'), role: String, access: String },
    { unique: 'user', lookup: 'role' }
  ),
  camps: entity(
    'ReliefCamp',
    {
      name: String,
      location: point,
      capacity: Number,
      occupancy: Number,
      facilities: [String],
      contact: String,
      status: String
    },
    { unique: 'name', geo: 'location' }
  ),
  households: entity(
    'Household',
    {
      reviewRequested: Boolean,
      identity: String,
      cardToken: String,
      registrationKey: String,
      registrationDigest: String,
      nameKey: String,
      mode: String,
      place: String,
      shelter: String,
      accessibility: String,
      medicalHelp: String,
      housing: String,
      identityConsentAt: Date,
      householdId: String,
      camp: { type: Schema.Types.ObjectId, ref: 'ReliefCamp' }
    },
    { base: Beneficiary, unique: 'householdId', lookup: 'camp' }
  ),
  members: entity(
    'HouseholdMember',
    {
      household: ref('Household'),
      name: String,
      age: Number,
      ageGroup: String,
      relationship: String,
      needs: [String]
    },
    { lookup: 'household' }
  ),
  assessments: entity(
    'NeedsAssessment',
    {
      household: ref('Household'),
      assessmentDate: Date,
      food: Number,
      water: Number,
      shelter: Number,
      medical: [String],
      other: [String]
    },
    { lookup: 'household' }
  ),
  warehouses: entity(
    'Warehouse',
    { name: String, location: point, manager: ref('User'), status: String },
    { unique: 'name', geo: 'location' }
  ),
  resources: entity(
    'ScopedResource',
    { warehouse: ref('Warehouse') },
    { base: Resource, lookup: 'warehouse' }
  ),
  movements: entity(
    'StockMovement',
    {
      resource: ref('ScopedResource'),
      quantity: Number,
      movementType: String,
      source: ref('Warehouse'),
      destination: ref('Warehouse'),
      timestamp: Date,
      responsibleUser: ref('User')
    },
    { lookup: 'resource' }
  ),
  cases: entity(
    'RecoveryCase',
    { household: ref('Household'), assistance: [String], milestones: [String], status: String },
    { lookup: 'household' }
  )
};
module.exports = { models, phases };
