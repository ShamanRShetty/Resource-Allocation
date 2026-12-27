const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
process.env.JWT_SECRET = randomUUID();
const app = require('../server');
const { provision } = require('../demoAccounts');
const { models: m } = require('../src/modules/operations/models');
test('membership dashboards, inventory, volunteer work and private donor reports', async (t) => {
  const dbName = 'relief_test_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27018/?directConnection=true', { dbName });
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const { accounts: a, scope } = await provision();
  const call = async (key, body, status = body ? 201 : 200, query = {}, path = '/dashboard') => {
    const { user, membership } = a[key];
    const res = await fetch(
      'http://127.0.0.1:' +
        server.address().port +
        '/api' +
        path +
        '?' +
        new URLSearchParams({ ...(membership && { response: membership.id }), ...query }),
      {
        headers: { Authorization: 'Bearer ' + user.getSignedJwtToken(), 'Content-Type': 'application/json' },
        method: body ? 'POST' : 'GET',
        body: body ? JSON.stringify(body) : undefined
      }
    );
    const data = await res.json();
    assert.equal(res.status, status, data.message);
    return data;
  };
  for (const key in a) assert.ok((await call(key)).metrics.length);
  await call('auditor', null, 403, { response: a.admin.membership.id });
  await call('volunteer', { kind: 'emergency' }, 403);
  const camp = (await m.camps.create({ ...scope, name: 'East', capacity: 50, occupancy: 20 })).id;
  const other = await m.camps.create({ ...scope, organization: new mongoose.Types.ObjectId(), name: 'West' });
  await call('field', null, 404, { camp: other.id });
  const household = (
    await m.households.create({
      ...scope,
      camp,
      householdId: 'HH1',
      name: 'Sample',
      familySize: 4,
      dependents: 1,
      registeredBy: a.field.user.id
    })
  ).id;
  const resource = (
    await m.resources.create({
      ...scope,
      name: 'Water',
      type: 'water',
      unit: 'L',
      warehouse: new mongoose.Types.ObjectId(),
      quantity: 5,
      addedBy: a.warehouse.user.id
    })
  ).id;
  const request = await call('field', { kind: 'request', resource, quantity: 8, camp });
  const value = (data, label) => data.metrics.find((x) => x.label === label).value;
  assert.equal(value(await call('ngo'), 'Resource shortages'), 1);
  await call('field', { kind: 'distribute', household, resource, quantity: 6 }, 409);
  assert.equal(value(await call('admin'), 'Served'), 0);
  await call('field', { kind: 'distribute', household, resource, quantity: 2 });
  assert.equal(value(await call('disaster', null, 200, { camp }), 'Served'), 1);
  assert.equal(value(await call('disaster', null, 200, { to: '2000-01-01' }), 'Served'), 0);
  await call('ngo', { kind: 'approve', parent: request.id });
  assert.equal(value(await call('disaster'), 'Pending approvals'), 0);
  await call('field', { kind: 'verify', household }, 403);
  await call('ngo', { kind: 'verify', household });
  assert.equal(value(await call('disaster'), 'Pending verification'), 0);
  const incident = await call('warehouse', { kind: 'discrepancy', note: 'Count mismatch' });
  assert.equal(value(await call('auditor'), 'Unresolved discrepancies'), 1);
  await call('disaster', { kind: 'resolve', parent: incident.id });
  assert.equal(value(await call('auditor'), 'Unresolved discrepancies'), 0);
  const shipment = await call('warehouse', { kind: 'outgoing', note: 'North route' });
  assert.equal(value(await call('admin'), 'Active shipments'), 1);
  await call('warehouse', { kind: 'receive', parent: shipment.id });
  assert.equal(value(await call('admin'), 'Active shipments'), 0);
  const { id } = await call('ngo', {
    kind: 'task',
    camp,
    assignee: String(a.volunteer.user.id),
    note: 'Check supplies'
  });
  const old = a.volunteer;
  const user = await require('../models/User').create({
    name: 'Second volunteer',
    role: 'volunteer',
    password: randomUUID(),
    email: 'second@example.invalid'
  });
  a.second = {
    user,
    membership: await m.memberships.create({ ...scope, user: user.id, role: 'volunteer', access: 'read' })
  };
  await call('second', { kind: 'complete', parent: id }, 404);
  await call('volunteer', { kind: 'complete', parent: id });
  await call('volunteer', { kind: 'complete', parent: id }, 409);
  assert.match((await call('auditor')).ledger, /Verified/);
  const Resource = require('../models/Resource');
  for (const donor of [old.user, a.donor.user])
    await Resource.create({
      name: 'Water',
      quantity: 5,
      unit: 'L',
      type: 'water',
      donor: donor.id,
      addedBy: donor.id,
      unitValue: 2
    });
  const report = await call('donor', null, 200, { detail: 'Donation history' });
  assert.equal(report.records.length, 1);
  assert.ok(!report.records[0].donor);
  await m.memberships.updateOne({ _id: a.field.membership.id }, { $set: { archivedAt: new Date() } });
  await call('field', null, 403);
  await call('field', { kind: 'emergency', camp, note: 'Road blocked' }, 403);
  await m.disasters.updateOne({ _id: scope.disaster }, { $set: { phase: 'Closed' } });
  await call('warehouse', { kind: 'incoming', note: 'New shipment' }, 403);
});
