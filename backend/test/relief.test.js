const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
process.env.JWT_SECRET = randomUUID();
const app = require('../server');
const User = require('../models/User');
const Resource = require('../models/Resource');
const Ledger = require('../models/Ledger');
const Beneficiary = require('../models/Beneficiary');
const AidLog = require('../models/AidLog');

test('field registration, recovery, inventory, retry and audit', async (t) => {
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
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth },
      body: JSON.stringify(body)
    });
    const data = await response.json();
    assert.equal(response.status, status, path + ' ' + data.message);
    return data;
  }
  const account = {
    name: 'Test Worker',
    email: 'worker@example.invalid',
    password: randomUUID(),
    role: 'field_worker'
  };
  await call('auth/signup', account, 400);
  const worker = (await call('auth/staff', account)).token;
  const sync = (records) =>
    call('sync/upload', { records }, 200, 'POST', worker).then((data) => data.results);
  const registration = {
    offlineId: randomUUID(),
    recordType: 'beneficiary',
    data: {
      name: 'Test Family',
      latitude: 0,
      longitude: 45,
      needs: [{ type: 'water', priority: 'critical' }]
    }
  };
  const registered = await sync([registration]);
  assert.deepEqual(registered.failed, []);
  const id = registered.success[0].createdId;
  assert.equal((await sync([registration])).duplicates.length, 1);
  const family = await Beneficiary.findById(id);
  assert.deepEqual([...family.location.coordinates], [45, 0]);
  assert.ok(family.vulnerabilityScore > 0);
  const report = await sync([
    {
      recordType: 'loss',
      offlineId: randomUUID(),
      data: {
        beneficiaryId: id,
        type: 'home_destroyed',
        description: 'Flood',
        recoveryNeeds: ['housing']
      }
    }
  ]);
  assert.deepEqual(report.failed, []);
  assert.ok((await Beneficiary.findById(id)).vulnerabilityScore > family.vulnerabilityScore);
  const route = 'recovery/' + report.success[0].createdId;
  await call('recovery/programs', { name: 'Housing assistance', service: 'housing' });
  await call('recovery/programs', {
    name: 'Other district only',
    district: 'North',
    service: 'housing'
  });
  const cases = await call('recovery', undefined, 200, 'GET', worker);
  assert.deepEqual(
    cases.cases[0].matches.map((p) => p.name),
    ['Housing assistance']
  );
  const progress = { recoveryStatus: 'in_progress', program: 'Housing assistance' };
  await call(route, progress, 403, 'PATCH', worker);
  await call(route, progress, 200, 'PATCH');
  const donor = (
    await call('auth/signup', { ...account, email: 'donor@example.invalid', role: 'donor' })
  ).token;
  await call('sync/upload', { records: [registration] }, 403, 'POST', donor);
  await call('beneficiaries', undefined, 403, 'GET', donor);
  const { donation } = await call(
    'donations/create',
    {
      name: 'Water',
      type: 'water',
      quantity: 10,
      unit: 'L',
      unitValue: 2
    },
    201,
    'POST',
    donor
  );
  const stock = await Resource.findById(donation._id);
  const plan = await call('logistics/match', undefined, 200, 'GET');
  assert.equal(plan.matches[0].totalAvailable, 10);
  assert.equal(plan.matches[0].criticalBeneficiaries, 1);
  await call('beneficiaries?search=Test', undefined, 200, 'GET', worker);
  await call('beneficiaries', { name: 'Second Household', nationalId: 'test-id' });
  await call('beneficiaries', { name: 'Third Household', nationalId: 'test-id' }, 409);
  await call('beneficiaries', { name: 'Bad location', longitude: 181, latitude: 50 }, 400);
  const available = async () => (await Resource.findById(stock.id)).availableQuantity;
  const hold = { resourceId: stock.id, beneficiaryIds: [id], quantityPerBeneficiary: 3 };
  await call('logistics/allocate', hold, 200);
  assert.equal(await available(), 7);
  await call('logistics/allocate', hold, 409);
  await call('logistics/allocate', { ...hold, release: true }, 200);
  assert.equal(await available(), 10);
  const item = { resourceId: stock.id, quantity: 3 };
  const aid = {
    beneficiaryId: id,
    verificationMethod: 'manual',
    notes: 'Verified by field team',
    items: [item]
  };
  await call('aid/distribute', { ...aid, items: [item, { ...item, quantity: 8 }] }, 409);
  assert.equal(await available(), 10);
  await call('logistics/allocate', hold, 200);
  const entry = { recordType: 'aid_log', offlineId: randomUUID(), data: aid };
  const result = await sync([entry]);
  assert.deepEqual(result.failed, []);
  assert.equal(await available(), 7);
  assert.equal((await sync([entry])).duplicates.length, 1);
  await call('aid/distribute', aid, 400);
  const cancel = 'aid/log/' + result.success[0].createdId + '/cancel';
  await call(cancel, { reason: 'Correction' }, 200, 'PUT');
  await call(cancel, { reason: 'Correction' }, 409, 'PUT');
  assert.equal(await available(), 10);
  const { tracking } = await call('tracking/create', {
    beneficiaryId: id,
    origin: { coordinates: [45.1, 0] }
  });
  const track = 'tracking/' + tracking.trackingId;
  await call(track + '/status', { status: 'DELIVERED' }, 409, 'PUT');
  await call(track + '/status', { status: 'IN_TRANSIT' }, 403, 'PUT', donor);
  await call(track + '/status', { status: 'IN_TRANSIT' }, 200, 'PUT');
  await call(track + '/status', { status: 'OUT_FOR_DELIVERY' }, 200, 'PUT');
  entry.data.trackingId = tracking.trackingId;
  await Promise.all([
    sync([{ ...entry, offlineId: randomUUID() }]),
    sync([{ ...entry, offlineId: randomUUID() }])
  ]);
  assert.equal(await available(), 7);
  assert.equal(await AidLog.countDocuments({ status: 'completed' }), 1);
  assert.equal(await Ledger.countDocuments({ transactionType: 'aid_distribution' }), 2);
  assert.equal((await call(track, undefined, 200, 'GET')).tracking.status, 'DELIVERED');
  const summary = await call('donor/stats', undefined, 200, 'GET', donor);
  assert.equal(summary.stats.beneficiariesHelped, 1);
  assert.equal(summary.recentAidDistributions.length, 1);
  assert.equal(summary.recentAidDistributions[0].beneficiary, undefined);
  const hash = summary.recentAidDistributions[0].transactionHash;
  const receipt = await call('donor/verify/' + hash, undefined, 200, 'GET', donor);
  assert.equal(receipt.verified, true);
  assert.equal(receipt.transaction.beneficiary, undefined);
  const trace = await call('donor/track/' + stock.id, undefined, 200, 'GET', donor);
  assert.equal(trace.resource.distributedQuantity, 3);
  assert.equal((await Ledger.verifyChain()).valid, true);
});
