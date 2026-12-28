const mongoose = require('mongoose');
const { randomUUID, createHash } = require('node:crypto');
const { z } = require('zod');
const { models: m } = require('../operations/models');
const { id } = require('../operations/validation');
const { context, lockResponse, appendEvent, Work } = require('../dashboard/work');
const { reject } = require('../../shared/errors');
const { validCapture } = require('../../shared/database/relief');
const { generateFaceEmbedding, compareEmbeddings } = require('../../shared/utilities/biometric');
const { faceThresholds } = require('../../config/environment.cts');
const text = z.string().trim().max(200);
const count = z.number().int().min(0).max(1000);
const person = z.strictObject({
  name: text.min(1),
  ageGroup: z.enum(['child', 'adult', 'older']),
  relationship: text
});
const basic = {
  name: text.min(1),
  phone: text,
  familySize: count.min(1),
  dependents: count,
  place: text,
  camp: id.optional(),
  needs: z.array(z.enum(['food', 'water', 'shelter', 'medicine', 'clothing', 'hygiene', 'other'])).max(7),
  priority: z.enum(['medium', 'high', 'critical'])
};
const registration = z
  .strictObject({
    ...basic,
    mode: z.enum(['emergency', 'detailed']),
    operationId: z.uuid(),
    members: z.array(person).max(100),
    housing: z.enum(['unknown', 'intact', 'home_damaged', 'home_destroyed']),
    shelter: text,
    accessibility: text,
    medicalHelp: text,
    consent: z.boolean()
  })
  .refine(
    (d) =>
      (d.place || d.camp) &&
      d.dependents <= d.familySize &&
      d.members.length <= d.familySize &&
      (d.mode === 'emergency' || d.members.length > 0)
  );
const normalize = (s) => s.trim().toLowerCase().replace(/\s+/g, ' ');
function parse(schema, value) {
  const check = schema.safeParse(value);
  if (!check.success) reject(400, 'Check household details');
  return check.data;
}
async function access({ query, user }, write = false) {
  const info = await context(user, query.response);
  if (
    !['field_worker', 'disaster_admin', 'ngo_coordinator'].includes(info.role) ||
    (write && !info.allowed.includes('distribute'))
  )
    reject(403, 'Household access required');
  return { ...info, active: { ...info.scope, archivedAt: null } };
}
const projection = 'name householdId mode familySize camp place verified vulnerabilityScore';
async function search(input) {
  const { active } = await access(input);
  const { q, token, camp, verified, page } = parse(
    z.object({
      q: text.optional(),
      token: z.uuid().optional(),
      camp: id.optional(),
      verified: z.enum(['yes', 'no']).optional(),
      page: z.coerce.number().int().min(1).max(10000).default(1)
    }),
    input.query
  );
  const match = {
    ...active,
    ...(camp && { camp }),
    ...(verified && { verified: verified === 'yes' ? true : { $ne: true } })
  };
  if (token) match.cardToken = token;
  else if (q) {
    const prefix = '^' + normalize(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    match.$or = [
      { householdId: q },
      { householdId: q.toUpperCase() },
      { phone: q },
      { nameKey: { $regex: prefix } },
      { nameKey: { $exists: false }, name: { $regex: prefix, $options: 'i' } }
    ];
  }
  const rows = await m.households
    .find(match, projection)
    .sort({ _id: -1 })
    .skip((page - 1) * 15)
    .limit(16)
    .lean();
  return { rows: rows.slice(0, 15), more: rows.length > 15 };
}
function matches(active, name, phone) {
  return {
    ...active,
    $or: [{ nameKey: normalize(name) }, { nameKey: { $exists: false }, name }, ...(phone ? [{ phone }] : [])]
  };
}
async function check(input) {
  const { active } = await access(input, true);
  const { name, phone } = parse(z.strictObject({ name: text.min(1), phone: text }), input.body);
  return { duplicate: !!(await m.households.exists(matches(active, name, phone))) };
}
async function profile(input) {
  const { active, scope, allowed } = await access(input);
  const household = parse(id, input.params.key);
  const row = await m.households
    .findOne(
      { ...active, _id: household },
      projection +
        ' identity cardToken phone dependents needs shelter accessibility medicalHelp housing scoreBreakdown registeredBy createdAt identityConsentAt reviewRequested biometric.capturedAt revision'
    )
    .lean();
  if (!row) reject(404, 'Household unavailable');
  const filter = { ...active, household };
  const [members, cases, assessments, events, aid] = await Promise.all([
    m.members.find(filter, 'name relationship ageGroup age needs').limit(100).lean(),
    m.cases.find(filter, 'assistance milestones status').sort({ _id: -1 }).limit(50).lean(),
    m.assessments
      .find(filter, 'food shelter water medical other assessmentDate')
      .sort({ assessmentDate: -1 })
      .limit(10)
      .lean(),
    Work.find({ ...scope, household }, 'kind at sequence')
      .sort({ sequence: -1 })
      .limit(50)
      .lean(),
    Work.find({ ...scope, household, kind: 'distribute' }, 'quantity resource at')
      .populate({ path: 'resource', match: scope, select: 'name unit' })
      .sort({ sequence: -1 })
      .limit(50)
      .lean()
  ]);
  const enrolled = !!row.biometric?.capturedAt;
  delete row.biometric;
  return {
    row,
    enrolled,
    members,
    cases,
    assessments,
    events,
    aid,
    write: allowed.includes('distribute'),
    supervisor: allowed.includes('verify')
  };
}
async function register(input) {
  const { member, scope, role, active } = await access(input, true);
  const data = parse(registration, input.body);
  const registrationKey = data.operationId;
  const registrationDigest = createHash('sha256')
    .update(JSON.stringify([member._id, data]))
    .digest('hex');
  return mongoose.connection.transaction(async (session) => {
    await lockResponse(scope, member, input.user, session);
    const prior = await m.households.findOne({ registrationKey }).session(session);
    if (prior) {
      if (prior.registrationDigest !== registrationDigest || prior.archivedAt)
        reject(409, 'Registration already used');
      return { id: prior.id, reference: prior.householdId };
    }
    if (data.camp && !(await m.camps.exists({ ...active, _id: data.camp }).session(session)))
      reject(404, 'Camp unavailable');
    const duplicate = !!(await m.households.exists(matches(active, data.name, data.phone)).session(session));
    const {
      name,
      familySize,
      phone,
      place,
      dependents,
      camp,
      mode,
      shelter,
      accessibility,
      medicalHelp,
      housing
    } = data;
    const identity = randomUUID();
    const h = new m.households({
      ...scope,
      registrationKey,
      registrationDigest,
      identity,
      cardToken: randomUUID(),
      householdId: 'RH-' + identity.slice(0, 8).toUpperCase() + '-' + identity.slice(9, 13).toUpperCase(),
      registeredBy: input.user.id,
      name,
      nameKey: normalize(name),
      familySize,
      phone,
      place,
      dependents,
      camp,
      mode,
      shelter,
      accessibility,
      medicalHelp,
      housing,
      identityConsentAt: data.consent ? new Date() : undefined,
      needs: data.needs.map((type) => ({ type, priority: data.priority })),
      losses: housing.startsWith('home_') ? [{ type: housing }] : [],
      medicalConditions: medicalHelp ? [{ condition: 'other', severity: data.priority }] : []
    });
    await h.save({ session });
    h.$session(session);
    await h.updateVulnerabilityScore();
    const link = { ...scope, household: h._id };
    if (data.members.length)
      await m.members.insertMany(
        data.members.map((p) => ({ ...link, ...p })),
        { session }
      );
    await new m.assessments({
      ...link,
      assessmentDate: new Date(),
      medical: medicalHelp ? [medicalHelp] : [],
      other: data.needs
    }).save({ session });
    const event = { ...link, camp, actor: input.user.id, role, at: new Date() };
    await appendEvent(scope, { ...event, kind: 'registered' }, session);
    if (duplicate)
      await appendEvent(
        scope,
        { ...event, kind: 'duplicate', note: 'Possible matching name or phone. Check manually.' },
        session
      );
    return { id: h.id, reference: h.householdId, duplicate };
  });
}
const command = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('edit'),
    ...basic,
    support: z
      .strictObject({
        shelter: text,
        medicalHelp: text,
        accessibility: text,
        housing: z.enum(['unknown', 'intact', 'home_damaged', 'home_destroyed'])
      })
      .optional(),
    revision: z.number().int().nonnegative()
  }),
  z.strictObject({ kind: z.literal('member'), member: id.optional(), ...person.shape }),
  z.strictObject({ kind: z.literal('card') }),
  z.strictObject({ kind: z.literal('manual') }),
  z.strictObject({
    kind: z.literal('face'),
    consent: z.literal(true),
    image: z.string().refine(validCapture)
  })
]);
async function update(input) {
  const { member, scope, role, active } = await access(input, true);
  const key = parse(id, input.params.key);
  const d = parse(command, input.body);
  let embedding;
  if (d.kind === 'face') {
    if (!(await m.households.exists({ ...active, _id: key }))) reject(404, 'Household unavailable');
    try {
      embedding = await generateFaceEmbedding(d.image);
    } catch {
      embedding = null;
    }
  }
  return mongoose.connection.transaction(async (session) => {
    await lockResponse(scope, member, input.user, session);
    const h = await m.households.findOne({ ...active, _id: key }).session(session);
    if (!h) reject(404, 'Household unavailable');
    let kind = d.kind;
    if (kind === 'member') {
      const where = { ...active, household: h._id };
      const personData = { name: d.name, relationship: d.relationship, ageGroup: d.ageGroup };
      if (d.member) {
        const changed = await m.members.updateOne(
          { ...where, _id: d.member },
          { $set: personData },
          { session }
        );
        if (!changed.matchedCount) reject(404, 'Member unavailable');
      } else {
        if ((await m.members.countDocuments(where).session(session)) >= Math.min(h.familySize, 100))
          reject(409, 'Check household size');
        await new m.members({ ...where, ...personData }).save({ session });
      }
    } else if (kind === 'card') {
      h.identity ||= randomUUID();
      h.cardToken = randomUUID();
    } else if (kind === 'edit') {
      if (h.revision !== d.revision) reject(409, 'Household changed. Refresh before editing.');
      if ((!d.camp && !d.place) || d.dependents > d.familySize) reject(400, 'Check household details');
      if (d.camp && !(await m.camps.exists({ ...active, _id: d.camp }).session(session)))
        reject(404, 'Camp unavailable');
      if (d.familySize < (await m.members.countDocuments({ ...active, household: key }).session(session)))
        reject(400, 'Household size is below the recorded member count');
      if (h.name !== d.name) {
        h.verified = false;
        h.biometric = undefined;
        h.identityConsentAt = undefined;
      }
      for (const field of ['name', 'phone', 'familySize', 'dependents', 'place', 'camp']) h[field] = d[field];
      if (h.mode && d.support) {
        // Preserve any independent losses or diagnoses already attached to the record.
        const { housing, medicalHelp } = d.support;
        if (h.housing !== housing) {
          const previous = h.losses.findIndex((loss) => loss.type === h.housing);
          if (previous >= 0) h.losses.splice(previous, 1);
          if (housing.startsWith('home_')) h.losses.push({ type: housing });
        }
        const medical = h.medicalHelp
          ? h.medicalConditions.findIndex((c) => c.condition === 'other' && !c.description)
          : -1;
        if (medical >= 0) h.medicalConditions.splice(medical, 1);
        if (medicalHelp) h.medicalConditions.push({ condition: 'other', severity: d.priority });
        h.set(d.support);
      }
      h.nameKey = normalize(d.name);
      h.needs = d.needs.map((type) => ({ type, priority: d.priority }));
      if (h.mode) await h.updateVulnerabilityScore();
      await new m.assessments({
        ...scope,
        household: h._id,
        assessmentDate: new Date(),
        medical: h.medicalHelp ? [h.medicalHelp] : [],
        other: d.needs
      }).save({ session });
    } else if (kind === 'face') {
      h.identityConsentAt = new Date();
      const original = h.biometric?.faceEmbedding;
      if (embedding?.length !== 128) kind = 'manual';
      else if (original?.length === 128) {
        kind = compareEmbeddings(original, embedding, faceThresholds().strongThreshold).match
          ? 'matched'
          : 'manual';
      } else {
        h.biometric = {
          faceEmbedding: Array.from(embedding),
          capturedBy: input.user.id,
          capturedAt: new Date()
        };
        kind = 'enrolled';
      }
    }
    if (kind === 'manual') h.set('reviewRequested', true);
    h.revision = (h.revision || 0) + 1;
    await h.save({ session });
    await appendEvent(
      scope,
      { ...scope, household: h._id, camp: h.camp, kind, actor: input.user.id, role, at: new Date() },
      session
    );
    return { kind };
  });
}
module.exports = { search, profile, register, check, update };
