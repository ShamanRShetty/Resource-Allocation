const mongoose = require('mongoose');
const { createHash } = require('node:crypto');
const { z } = require('zod');
const { models: m } = require('../operations/models');
const { contexts } = require('../operations/service');
const { canonical } = require('../auth/permissions');
const { id } = require('../operations/validation');
const { reject } = require('../../shared/errors');
const ref = mongoose.Schema.Types.ObjectId;
const schema = new mongoose.Schema({
  organization: ref,
  disaster: ref,
  camp: ref,
  actor: ref,
  role: String,
  kind: String,
  note: String,
  assignee: ref,
  household: ref,
  resource: ref,
  quantity: Number,
  parent: ref,
  at: Date,
  sequence: Number,
  previous: String,
  hash: String
});
schema.index({ organization: 1, disaster: 1, sequence: 1 }, { unique: true });
schema.index({ parent: 1 }, { unique: true, sparse: true });
schema.index({ organization: 1, disaster: 1, kind: 1, at: -1 });
const Work = mongoose.model('ResponseEvent', schema);
const fields = Object.keys(schema.paths)
  .filter((k) => !['hash', '__v'].includes(k))
  .sort();
function digest(row) {
  return createHash('sha256')
    .update(JSON.stringify(fields.map((k) => row[k] ?? null)))
    .digest('hex');
}
async function verify(scope) {
  let previous = '',
    count = 0;
  for await (const row of Work.find(scope).sort({ sequence: 1 }).lean().cursor()) {
    if (row.sequence !== ++count || row.previous !== previous || digest(row) !== row.hash)
      return 'Mismatch at ' + count;
    previous = row.hash;
  }
  return count ? 'Verified · ' + count : 'No events';
}
const field = ['emergency', 'damage', 'distribute', 'request', 'duplicate'];
const warehouse = ['incoming', 'outgoing', 'discrepancy', 'receive'];
const manager = [...field, ...warehouse, 'verify', 'task', 'approve', 'resolve', 'review'];
const actions = {
  field_worker: field,
  ngo_coordinator: manager,
  disaster_admin: manager,
  warehouse_manager: warehouse,
  volunteer: ['complete']
};
async function context(user, key) {
  if (user.role === 'donor') reject(403, 'Staff only');
  const rows = await contexts({ user });
  const member = rows.find((r) => String(r._id) === key);
  if (!member) reject(403, 'Select an authorized membership');
  const role = canonical(member.role);
  const scope = { organization: member.organization._id, disaster: member.disaster._id };
  const allowed =
    member.disaster.phase !== 'Closed' && (member.access === 'write' || role === 'volunteer')
      ? actions[role] || []
      : [];
  return { scope, member, rows, role, allowed };
}
const text = z.string().trim().min(1).max(300);
const stock = { resource: id, quantity: z.number().int().positive().max(1e8) };
const forms = {
  verify: { household: id },
  task: { note: text, assignee: id, camp: id },
  emergency: { note: text, camp: id },
  damage: { note: text, household: id },
  duplicate: { household: id, note: text },
  discrepancy: { note: text },
  request: { ...stock, camp: id },
  distribute: { ...stock, household: id },
  incoming: { note: text },
  outgoing: { note: text }
};
const closes = {
  approve: ['request'],
  complete: ['task'],
  review: ['duplicate'],
  resolve: ['discrepancy', 'emergency', 'damage'],
  receive: ['incoming', 'outgoing']
};
async function post({ user, query, body }) {
  const { scope, role, allowed, member } = await context(user, query.response);
  const kind = body?.kind;
  if (!allowed.includes(kind)) reject(403, 'Action not permitted');
  const result = z
    .object({ kind: z.literal(kind), ...(forms[kind] || { parent: id }) })
    .strict()
    .safeParse(body);
  if (!result.success) reject(400, 'Check required fields and quantity');
  const data = result.data;
  return mongoose.connection.transaction(async (session) => {
    await lockResponse(scope, member, user, session);
    async function get(Model, filter) {
      const row = await Model.findOne({ ...scope, archivedAt: null, ...filter }).session(session);
      if (!row) reject(404, 'Record unavailable');
      return row;
    }
    const entry = { ...data, ...scope, actor: user.id, role, at: new Date() };
    if (data.parent) {
      const parent = await Work.findOne({
        ...scope,
        _id: data.parent,
        kind: { $in: closes[kind] },
        ...(kind === 'complete' && { assignee: user.id })
      }).session(session);
      if (!parent) reject(404, 'Assignment unavailable');
      if (await Work.exists({ parent: data.parent }).session(session)) reject(409, 'Already closed');
      entry.camp = parent.camp;
    }
    if (data.assignee) await get(m.memberships, { user: data.assignee, role: 'volunteer' });
    if (data.camp) await get(m.camps, { _id: data.camp });
    if (data.household) {
      const h = await get(m.households, { _id: data.household });
      entry.camp = h.camp;
      if (kind === 'verify') {
        if (h.verified && !h.reviewRequested) reject(409, 'Already verified');
        h.reviewRequested = false;
        h.verified = true;
        h.verifiedAt = entry.at;
        h.verifiedBy = user.id;
        await h.save({ session });
      }
      if (kind === 'distribute') {
        h.aidReceived = true;
        h.lastAidDate = entry.at;
        h.aidCount = (h.aidCount || 0) + 1;
        await h.save({ session });
      }
    }
    if (data.resource) {
      const resource = await get(m.resources, { _id: data.resource });
      if (kind === 'distribute') await resource.recordDistribution(data.quantity, data.household);
    }
    return appendEvent(scope, entry, session);
  });
}
async function lockResponse(scope, member, user, session) {
  // Serialize the scope log and conflict with concurrent permission and lifecycle edits.
  for (const [Model, filter] of [
    [m.disasters, { _id: scope.disaster, phase: { $ne: 'Closed' } }],
    [m.organizations, { _id: scope.organization, verificationStatus: 'verified' }],
    [m.memberships, { ...scope, _id: member._id, user: user.id, role: member.role, access: member.access }]
  ]) {
    if (
      !(await Model.updateOne({ ...filter, archivedAt: null }, { $inc: { revision: 1 } }, { session }))
        .matchedCount
    )
      reject(403, 'Response changed');
  }
}
async function appendEvent(scope, entry, session) {
  const last = await Work.findOne(scope).sort({ sequence: -1 }).session(session);
  const row = new Work({ ...entry, sequence: (last?.sequence || 0) + 1, previous: last?.hash || '' });
  row.hash = digest(row);
  await row.save({ session });
  return { id: row.id };
}
module.exports = { Work, context, verify, post, closes, lockResponse, appendEvent };
