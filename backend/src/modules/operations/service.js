const mongoose = require('mongoose');
const { models } = require('./models');
const { fields, id, parse } = require('./validation');
const { reject } = require('../../shared/errors');
const User = require('../auth/User.model');
const catalog = ['disasters', 'organizations', 'memberships'];
const { grants, managers: managerRoles, platform } = require('../auth/permissions');
const active = { archivedAt: null };
const relations = {
  households: { camp: 'camps' },
  members: { household: 'households' },
  assessments: { household: 'households' },
  cases: { household: 'households' },
  resources: { warehouse: 'warehouses' },
  movements: { source: 'warehouses', destination: 'warehouses', resource: 'resources' }
};
function valid(value) {
  if (!id.safeParse(value).success) reject(400, 'Expected an object ID');
  return value;
}
async function requireRecord(kind, filter, session, lock = false) {
  const where = { ...filter, ...active };
  const record = await (
    lock
      ? models[kind].findOneAndUpdate(where, { $inc: { revision: 1 } }, { new: true })
      : models[kind].findOne(where)
  ).session(session);
  if (!record) reject(404, 'Record unavailable');
  return record;
}
async function contexts({ user }) {
  const rows = await models.memberships
    .find({ ...active, user: user.id })
    .populate('disaster', 'name phase archivedAt')
    .populate('organization', 'name verificationStatus archivedAt');
  return rows
    .filter(
      (r) =>
        r.disaster &&
        r.organization &&
        !r.disaster.archivedAt &&
        !r.organization.archivedAt &&
        r.organization.verificationStatus === 'verified'
    )
    .map((r) => ({ ...r.toObject(), permissions: grants(r) }));
}
// Serialize mutations with lifecycle and membership changes on the same parents.
async function parents(scope, session) {
  const disaster = await requireRecord('disasters', { _id: scope.disaster }, session, !!session);
  const org = await requireRecord('organizations', { _id: scope.organization }, session, !!session);
  if (org.verificationStatus !== 'verified') reject(403, 'Organization unavailable');
  if (session && disaster.phase === 'Closed') reject(409, 'Disaster is closed');
}
async function authorize(kind, user, query, session) {
  if (!Object.hasOwn(models, kind)) reject(404, 'Unknown entity');
  if (catalog.includes(kind)) {
    if (!platform(user.role, 'catalog')) reject(403, 'Administrator required');
    return {};
  }
  const scope = { disaster: valid(query.disaster), organization: valid(query.organization) };
  const membership = await models.memberships
    .findOne({ ...active, ...scope, user: user.id })
    .session(session);
  if (!membership) reject(403, 'Membership required');
  if (!grants(membership)[session ? 'write' : 'read'].includes(kind)) reject(403, 'Write access required');
  await parents(scope, session);
  return scope;
}
async function managers({ user, query }) {
  const scope = await authorize('warehouses', user, query, null);
  const ids = await models.memberships.distinct('user', { ...scope, ...active, role: { $in: managerRoles } });
  return User.find({ _id: { $in: ids }, isActive: true, role: { $ne: 'donor' } })
    .select('name')
    .sort({ name: 1 });
}
function project(kind) {
  return [
    ...Object.keys(fields[kind]),
    'organization',
    'disaster',
    'createdAt',
    'updatedAt',
    ...({ movements: ['responsibleUser'], disasters: ['status'] }[kind] || [])
  ].join(' ');
}
async function read({ params: { kind, key }, query, user }) {
  const scope = await authorize(kind, user, query, null);
  const where = { ...active, ...scope };
  if (!key) return models[kind].find(where).select(project(kind)).sort({ createdAt: -1, _id: -1 }).lean();
  const item = await models[kind]
    .findOne({ ...where, _id: valid(key) })
    .select(project(kind))
    .lean();
  if (!item) reject(404, 'Record unavailable');
  return item;
}
async function check(kind, row, scope, session, user) {
  if (kind === 'disasters') {
    if (row.endDate && row.endDate < row.startDate) reject(400, 'End precedes start');
    row.status = row.phase === 'Closed' ? 'closed' : row.phase === 'Preparedness' ? 'planned' : 'active';
  }
  if (kind === 'memberships') {
    if (!(await User.exists({ _id: row.user, isActive: true, role: { $ne: 'donor' } }).session(session)))
      reject(400, 'Active staff required');
    if (!grants({ role: row.role, access: 'write' }).write.length && row.access !== 'read')
      reject(400, 'Observers require read access');
  }
  if (kind === 'warehouses') {
    await requireRecord('memberships', { ...scope, user: row.manager, role: { $in: managerRoles } }, session);
    if (!(await User.exists({ _id: row.manager, isActive: true, role: { $ne: 'donor' } }).session(session)))
      reject(400, 'Active manager required');
  }
  if (kind === 'camps' && row.occupancy > row.capacity) reject(400, 'Capacity exceeded');
  if (kind === 'households' && row.isModified('verified')) {
    row.verifiedBy = row.verified ? user.id : undefined;
    row.verifiedAt = row.verified ? new Date() : undefined;
  }
  for (const [field, target] of Object.entries(relations[kind] || {})) {
    if (row[field]) await requireRecord(target, { ...scope, _id: row[field] }, session);
  }
  if (kind === 'movements') {
    if (row.source.equals(row.destination)) reject(400, 'Choose distinct warehouses');
    await requireRecord('resources', { ...scope, _id: row.resource, warehouse: row.source }, session);
  }
}
async function ensureUnused(kind, row, scope, session) {
  const children = [];
  if (kind === 'disasters' || kind === 'organizations') {
    const field = kind === 'disasters' ? 'disaster' : 'organization';
    for (const [name, Model] of Object.entries(models))
      if (!['organizations', 'disasters'].includes(name))
        children.push(Model.exists({ ...active, [field]: row.id }));
  }
  for (const [child, refs] of Object.entries(relations))
    for (const [field, parent] of Object.entries(refs)) {
      if (parent === kind) children.push(models[child].exists({ ...active, ...scope, [field]: row.id }));
    }
  for (const child of children)
    if (await child.session(session)) reject(409, 'Reassign or archive dependent records first');
}
// A receipt is committed with its create so a lost response cannot duplicate it.
const Receipt = mongoose.model(
  'ScopedReceipt',
  new mongoose.Schema({
    operationId: { type: String, unique: true },
    payload: String,
    owner: String,
    organization: String,
    disaster: String,
    membership: String,
    kind: String,
    record: String
  })
);
function fingerprint(data) {
  return require('node:crypto').createHash('sha256').update(JSON.stringify(data)).digest('hex');
}
function replay({ body, user, query }) {
  const { operationId, owner, membership, kind, data } = body || {};
  if (owner !== String(user.id) || !['camps', 'warehouses', 'households'].includes(kind))
    reject(403, 'Wrong queue owner or entity');
  if (typeof operationId !== 'string' || !require('zod').z.uuid().safeParse(operationId).success)
    reject(400, 'Invalid operation');
  return change('create', {
    user,
    query,
    params: { kind },
    body: data,
    receipt: { owner, operationId, membership: valid(membership), kind }
  });
}
function change(method, input) {
  return mongoose.connection.transaction(async (session) => {
    const {
      params: { kind, key },
      body,
      user,
      query
    } = input;
    const scope = await authorize(kind, user, query, session);
    const deleting = method === 'delete';
    const data = deleting ? {} : parse(kind, body, !!key);
    const receipt = input.receipt && { ...input.receipt, ...scope };
    if (receipt) {
      await requireRecord('memberships', { ...scope, _id: receipt.membership, user: user.id }, session);
      const existing = await Receipt.findOne(receipt).session(session);
      if (existing) {
        if (existing.payload !== fingerprint(data))
          reject(409, 'Operation already used with different content');
        return { _id: existing.record, duplicate: true };
      }
    }
    const Model = models[kind];
    const row = key
      ? await requireRecord(kind, { ...scope, _id: valid(key) }, session)
      : new Model({ ...data, ...scope });
    if (kind === 'memberships') {
      // Always allow revocation, even after closure or suspension.
      if (deleting) {
        await requireRecord('disasters', { _id: row.disaster }, session, true);
        await requireRecord('organizations', { _id: row.organization }, session, true);
      } else await parents({ organization: row.organization, disaster: row.disaster }, session);
    }
    if (deleting) {
      if (kind !== 'memberships') await ensureUnused(kind, row, scope, session);
      row.archivedAt = new Date();
    } else {
      if (key) row.set(data);
      if (!key && kind === 'households') row.registeredBy = user.id;
      if (!key && kind === 'resources') row.addedBy = user.id;
      if (kind === 'movements') row.responsibleUser = user.id;
      await check(kind, row, scope, session, user);
    }
    // Revocation cannot be blocked by a warehouse. Retain its historical manager
    // and close it until an active manager is assigned.
    if (kind === 'memberships' && (deleting || (data.role && !managerRoles.includes(data.role)))) {
      await models.warehouses.updateMany(
        { ...active, organization: row.organization, disaster: row.disaster, manager: row.user },
        { $set: { status: 'closed' } },
        { session }
      );
    }
    if (kind === 'memberships')
      await User.updateOne(
        { _id: row.user, role: { $nin: ['admin', 'super_admin'] } },
        { $set: { scopedOnly: true } },
        { session }
      );
    await row.save({ session });
    if (receipt)
      await new Receipt({ ...receipt, record: row.id, payload: fingerprint(data) }).save({ session });
    return { _id: row.id, archived: deleting };
  });
}
module.exports = { replay, contexts, managers, read, change };
