const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
process.env.JWT_SECRET = randomUUID();
const app = require('../server');
const User = require('../models/User');
const Resource = require('../models/Resource');
const Beneficiary = require('../models/Beneficiary');

test('scoped operations, membership, isolation and migration', async (t) => {
  const dbName = 'relief_test_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27018/?directConnection=true', {
    dbName,
    serverSelectionTimeoutMS: 4000
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const admin = await User.create({
    name: 'Test Supervisor',
    email: 'supervisor@example.invalid',
    role: 'admin',
    password: randomUUID()
  });
  const token = admin.getSignedJwtToken();
  async function call(path, body, status = 201, method = 'POST', auth = token) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/operations/' + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth },
      body: JSON.stringify(body)
    });
    const data = await response.json();
    assert.equal(response.status, status, path + ' ' + data.message);
    return data;
  }
  const worker = await User.create({ name: 'Worker', email: 'w@example.invalid', password: randomUUID() });
  const wt = worker.getSignedJwtToken();
  const location = { type: 'Point', coordinates: [76, 10] };
  const date = '2026-01-01';
  const org = (name) =>
    call('organizations', { name, type: 'ngo', location, contact: 'test', verificationStatus: 'verified' });
  const incident = (name) =>
    call('disasters', {
      name,
      type: 'flood',
      area: location,
      severity: 'high',
      phase: 'Response',
      startDate: date
    });
  const a = await org('East'),
    b = await org('West'),
    x = await incident('Flood'),
    y = await incident('Storm');
  const grant = (o, d, user = admin.id, role = 'manager', access = 'write') =>
    call('memberships', { organization: o._id, disaster: d._id, user, role, access });
  const scope = (o, d) => '?organization=' + o._id + '&disaster=' + d._id;
  const ax = scope(a, x),
    bx = scope(b, x),
    ay = scope(a, y);
  const firstGrant = await grant(a, x);
  await grant(b, x);
  await grant(a, y);
  const permission = await grant(a, x, worker.id, 'observer', 'read');
  const get = (path, status = 200, auth = token) => call(path, undefined, status, 'GET', auth);
  const camp = {
    name: 'Base',
    capacity: 20,
    occupancy: 1,
    facilities: ['water'],
    contact: 'test',
    status: 'open',
    location
  };
  const base = await call('camps' + ax, camp);
  await call('camps' + bx, camp);
  await call('camps' + ay, camp);
  await call('camps' + ax, camp, 409);
  await call('camps' + ax, { ...camp, occupancy: 21 }, 400);
  assert.equal((await get('contexts', 200, wt)).length, 1);
  assert.equal((await get('camps' + ax, 200, wt)).length, 1);
  for (const other of [ay, bx]) {
    await get('camps' + other, 403, wt);
    await get('camps/' + base._id + other, 404);
    await call('camps/' + base._id + other, { occupancy: 3 }, 404, 'PATCH');
  }
  await call('camps' + ax, camp, 403, 'POST', wt);
  await get('members' + ax, 403, wt);
  const queued = {
    operationId: randomUUID(),
    owner: admin.id,
    membership: firstGrant._id,
    kind: 'camps',
    data: { ...camp, name: 'Queued camp' }
  };
  await call('replay' + ax, queued, 403, 'POST', wt);
  await call('replay' + bx, queued, 404);
  const accepted = await call('replay' + ax, queued, 200);
  const retry = await call('replay' + ax, queued, 200);
  assert.equal(retry._id, accepted._id);
  assert.equal(retry.duplicate, true);
  await call('replay' + ax, { ...queued, data: { ...queued.data, name: 'Changed' } }, 409);
  await call('memberships/' + permission._id, { role: 'volunteer', access: 'write' }, 400, 'PATCH');
  await call('memberships/' + permission._id, { role: 'volunteer' }, 200, 'PATCH');
  await get('households' + ax, 403, wt);
  await call('memberships/' + permission._id, { role: 'warehouse_manager', access: 'write' }, 200, 'PATCH');
  await get('households' + ax, 403, wt);
  await get('warehouses' + ax, 200, wt);
  await call('memberships/' + permission._id, { role: 'auditor', access: 'read' }, 200, 'PATCH');
  await get('organizations', 403, wt);
  const family = {
    name: 'Family',
    householdId: 'A1',
    familySize: 3,
    dependents: 1,
    camp: base._id,
    location
  };
  await call('households' + bx, family, 404);
  await call('households' + ax, { ...family, organization: b._id }, 400);
  const household = (await call('households' + ax, family))._id;
  await call('members' + ax, { household, name: 'Child', age: 8, relationship: 'child', needs: ['food'] });
  await call('assessments' + ax, {
    household,
    assessmentDate: date,
    food: 3,
    water: 5,
    shelter: 1,
    medical: [],
    other: []
  });
  await call('cases' + ax, { household, assistance: ['food'], milestones: [], status: 'open' });
  await call('camps/' + base._id + ax, undefined, 409, 'DELETE');
  const warehouse = (name) => call('warehouses' + ax, { name, manager: admin.id, status: 'open', location });
  const source = (await warehouse('A'))._id,
    destination = (await warehouse('B'))._id;
  const resource = (
    await call('resources' + ax, { warehouse: source, name: 'Rice', quantity: 50, unit: 'kg', type: 'food' })
  )._id;
  await call('movements' + ax, {
    source,
    destination,
    resource,
    quantity: 15,
    timestamp: date,
    movementType: 'transfer'
  });
  assert.equal(await Resource.countDocuments(), 0);
  assert.equal(await Beneficiary.countDocuments(), 0);
  await call('memberships/' + permission._id, undefined, 200, 'DELETE');
  await get('camps' + ax, 403, wt);
  await get('camps', 400);
  await get('camps' + ax, 401, randomUUID());
  await call('camps' + ax, { ...camp, location: { type: 'Point', coordinates: [190, 30] } }, 400);
  const restored = await grant(a, x, worker.id);
  assert.equal((await get('managers' + ax)).length, 2);
  const depot = await call('warehouses' + ax, {
    name: 'Temporary',
    manager: worker.id,
    status: 'open',
    location
  });
  await call('memberships/' + restored._id, undefined, 200, 'DELETE');
  assert.equal((await get('warehouses/' + depot._id + ax)).status, 'closed');
  await call('warehouses/' + depot._id + ax, undefined, 200, 'DELETE');
  await get('warehouses/' + depot._id + ax, 404);
  await call('disasters/' + x._id, { phase: 'Closed' }, 200, 'PATCH');
  await call('camps/' + base._id + ax, { occupancy: 2 }, 409, 'PATCH');
  assert.equal((await get('camps/' + base._id + ax)).occupancy, 1);
  const { migrate } = require('../scripts/migrate-v3');
  const db = mongoose.connection.db;
  const legacy = await Beneficiary.create({ name: 'Legacy', registeredBy: admin.id });
  assert.equal((await migrate(db)).collections.beneficiaries.pending, 1);
  assert.equal((await db.collection('beneficiaries').findOne()).legacyScope, undefined);
  assert.equal((await migrate(db, true)).collections.beneficiaries.modified, 1);
  assert.equal((await migrate(db, true)).collections.beneficiaries.modified, 0);
  assert.equal((await db.collection('beneficiaries').findOne()).householdId, 'legacy-' + legacy.id);
});
