const User = require('./models/User');
const { models: m } = require('./src/modules/operations/models');
const { randomUUID } = require('node:crypto');
const roles = {
  admin: 'admin',
  disaster: 'disaster_admin',
  ngo: 'ngo_coordinator',
  field: 'field_worker',
  warehouse: 'warehouse_manager',
  volunteer: 'volunteer',
  donor: 'donor',
  auditor: 'auditor'
};
async function provision() {
  const db = User.db.name;
  if (
    !(
      (db === 'resilience_demo' && process.env.LOCAL_DEMO === 'true') ||
      /^relief_test_[a-f0-9]+$/.test(db)
    ) ||
    User.db.host !== '127.0.0.1' ||
    process.env.NODE_ENV === 'production'
  )
    throw Error('Local demo or isolated test required');
  const get = async (Model, where, data) =>
    (await Model.findOne(where)) || Model.create({ ...where, ...data });
  const disaster = await get(
    m.disasters,
    { name: 'Coastal response', archivedAt: null },
    { phase: 'Response', status: 'active' }
  );
  const organization = await get(
    m.organizations,
    { name: 'Community relief', archivedAt: null },
    { verificationStatus: 'verified' }
  );
  const scope = { organization: organization._id, disaster: disaster._id, archivedAt: null };
  const accounts = {};
  for (const [key, role] of Object.entries(roles)) {
    const user = await get(
      User,
      { email: key + '@roles.example.invalid' },
      {
        name: 'Local ' + role.replaceAll('_', ' '),
        password: randomUUID(),
        role,
        scopedOnly: !['admin', 'donor'].includes(role)
      }
    );
    if (
      user.role !== role ||
      !user.isActive ||
      (await User.exists({ _id: user.id, factor: { $type: 'string' } }))
    )
      continue;
    const membership =
      role === 'donor'
        ? null
        : await get(
            m.memberships,
            { ...scope, user: user._id },
            {
              role: key === 'admin' ? 'disaster_admin' : role,
              access: ['auditor', 'volunteer'].includes(role) ? 'read' : 'write'
            }
          );
    accounts[key] = { user, membership };
  }
  return { accounts, scope };
}
module.exports = { provision };
