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
  const scopedStaff=await call('auth/staff', account)
  await call('beneficiaries', undefined,403,'GET',scopedStaff.token)
  const legacyWorker=await User.create({...account,email:'existing@example.invalid'})
  const worker=legacyWorker.getSignedJwtToken();
  const sync = (records) =>
    call('sync/upload', { records:records.map(r=>({...r,owner:legacyWorker.id,scope:'legacy'})) }, 200, 'POST', worker).then((data) => data.results);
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
  await call('beneficiaries/' + id, undefined, 409, 'DELETE');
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
  await call('beneficiaries/' + id, undefined, 409, 'DELETE');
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
  await t.test('duplicate decisions and audit records commit together, once', async () => {
    const household = await Beneficiary.create({
      name: 'Review example', registeredBy: admin.id,
      duplicateReview: { status: 'pending', matchedBeneficiaryId: id }
    });
    const path = 'beneficiaries/' + household.id + '/review';
    const decision = { decision: 'duplicate', note: 'Confirmed by supervisor' };
    const append = Ledger.addBlock;
    try {
      Ledger.addBlock = async () => { throw new Error('Simulated audit outage'); };
      await call(path, decision, 500, 'PUT');
    } finally {
      Ledger.addBlock = append;
    }
    assert.equal((await Beneficiary.findById(household.id)).duplicateReview.status, 'pending');
    const statuses = await Promise.all([1, 2].map(async () => {
      const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(decision)
      });
      return response.status;
    }));
    assert.deepEqual(statuses.sort(), [200, 409]);
    assert.equal(await Ledger.countDocuments({ transactionType: 'duplicate_review_resolved' }), 1);
    assert.equal((await Beneficiary.findById(household.id)).status, 'duplicate');
  });

  await t.test('invalid and duplicate households are excluded from operational totals', async () => {
    const record = await call('beneficiaries', { name: 'Archive example' });
    const path = 'beneficiaries/' + record.beneficiary._id;
    await call(path, undefined, 200, 'DELETE');
    const active = await Beneficiary.countDocuments({ status: 'active' });
    const { stats } = await call('beneficiaries/stats/overview', undefined, 200, 'GET');
    assert.equal(stats.total, active);
    assert.equal((await call('beneficiaries', undefined, 200, 'GET')).total, active);
    assert.equal((await call('stats', undefined, 200, 'GET')).beneficiaries, active);
  });

  await t.test('household sizes are whole numbers and edits preserve valid counts', async () => {
    await call('beneficiaries', { name: 'Fractional', familySize: 1.5 }, 400);
    await call('beneficiaries/' + id, { dependents: 5, familySize: 2 }, 400, 'PUT');
    await call('beneficiaries/' + id, { status: 'invalid' }, 403, 'PUT', worker);
    await call('beneficiaries?page=0', undefined, 400, 'GET');
    await call('beneficiaries?limit=0', undefined, 400, 'GET');
  });
  assert.equal((await Ledger.verifyChain()).valid, true);
});

test('sample data reconciles with inventory and cannot overwrite existing records', async (t) => {
  const dbName = 'resilience_sample_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27018/?directConnection=true', { dbName });
  t.after(async () => {
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const seed = require('../seed');
  await seed();
  assert.equal(await Beneficiary.countDocuments({ aidReceived: true }), 3);
  assert.equal(await AidLog.countDocuments({ status: 'completed' }), 3);
  assert.equal(await Resource.countDocuments({ distributedQuantity: 2 }), 3);
  assert.equal(await Ledger.countDocuments({ transactionType: 'aid_distribution' }), 3);
  assert.equal((await Ledger.verifyChain()).valid, true);
  const { review, reasonsFor } = require('../review-data');
  const example = { name: 'अनन्या', familySize: 1, registeredBy: 'example' };
  assert.deepEqual(reasonsFor('beneficiaries', example), []);
  assert.deepEqual(reasonsFor('beneficiaries', { ...example, name: 'Test123' }), ['possible placeholder name']);
  const incomplete = await Beneficiary.collection.insertOne({ name: 'Dummy', phone: 'private-field' });
  const results = [];
  await review(mongoose.connection.db, row => results.push(row));
  const flagged = results.find(row => row.id?.equals(incomplete.insertedId));
  assert.ok(flagged.reasons.includes('missing registration owner'));
  assert.equal(flagged.name, undefined);
  assert.equal(flagged.phone, undefined);
  assert.equal(results.find(row => row.collection === 'users' && row.scanned).flagged, 0);
  assert.equal(await Beneficiary.countDocuments(), 11);
  const original = await User.findOne();
  await assert.rejects(seed(), /not empty/);
  assert.ok(await User.exists({ _id: original._id }));
  assert.equal(await Beneficiary.countDocuments(), 11);
});

test('registration review selects only a unique matching database', async () => {
  const { selectDatabase, diagnostic } = require('../review-data');
  const names = ['relief'];
  const client = { db: (databaseName = 'relief') => ({
    databaseName,
    admin: () => ({ listDatabases: async () => ({ databases: names.map(name => ({ name })) }) }),
    listCollections: () => ({ toArray: async () => ['users', 'beneficiaries'] })
  }) };
  const uri = 'mongodb+srv://example.invalid/?retryWrites=true';
  assert.equal((await selectDatabase(client, uri)).databaseName, 'relief');
  names.push('other');
  await assert.rejects(selectDatabase(client, uri), /ambiguous/);
  assert.equal((await selectDatabase(client, 'mongodb://host1,host2/relief')).databaseName, 'relief');
  names.length = 0;
  await assert.rejects(selectDatabase(client, uri), /missing/);
  for (const [code, message] of [[18, /Authentication/], [13, /Access denied/], ['ENOTFOUND', /DNS/], ['ECONNREFUSED', /refused/]]) {
    const output = diagnostic({ code, message: 'private-value' }, 'connection');
    assert.match(output, message);
    assert.doesNotMatch(output, /private-value/);
  }
});

test('explicit database selection works without Atlas listing permissions', async () => {
  const { selectDatabase, diagnostic } = require('../review-data');
  const denied = Object.assign(new Error('private-value'), { code: 8000 });
  const client = { db: (databaseName = 'app') => ({
    databaseName,
    admin: () => ({ listDatabases: async () => { throw denied; } }),
    listCollections: () => { throw denied; }
  }) };
  const uri = 'mongodb+srv://example.invalid/';
  await assert.rejects(selectDatabase(client, uri), denied);
  assert.match(diagnostic(denied, 'database selection'), /--db/);
  assert.equal((await selectDatabase(client, uri, 'relief')).databaseName, 'relief');
  assert.equal((await selectDatabase(client, uri + 'app')).databaseName, 'app');
  await assert.rejects(selectDatabase(client, uri, ''), /database-argument/);
});

test('reset backs up relief records, preserves accounts and rolls back a failed reseed', async t => {
  const fs = require('node:fs');
  const path = require('node:path');
  const reset = require('../reset-and-seed');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'reset-test-'));
  const dbName = 'reset_test_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27018/?directConnection=true', { dbName });
  const conn = mongoose.connection;
  t.after(async () => {
    if (conn.name === dbName) await conn.dropDatabase();
    await mongoose.disconnect();
    fs.rmSync(root, { recursive: true, force: true });
  });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const password = randomUUID();
  const admin = await User.create({ name: 'Admin', email: 'admin@example.invalid', role: 'admin', password });
  const users = await User.collection.find().toArray();
  const original = await Beneficiary.create({ name: 'Old registration', registeredBy: admin.id });
  await conn.db.collection('unrelated').insertOne({ record: 'preserve' });
  assert.equal(await reset(conn, () => false, root), null);
  assert.equal(fs.readdirSync(root).length, 0);
  const first = await reset(conn, () => true, root);
  const file = fs.readFileSync(path.join(first.directory, 'beneficiaries.bson'));
  assert.ok(mongoose.mongo.BSON.deserialize(file)._id.equals(original._id));
  assert.equal(await Beneficiary.findById(original._id), null);
  const state = await Ledger.find().sort('blockNumber').lean();
  const verify = Ledger.verifyChain;
  try {
    Ledger.verifyChain = async () => ({ valid: false });
    await assert.rejects(reset(conn, () => true, root), /verification failed/);
  } finally {
    Ledger.verifyChain = verify;
  }
  assert.deepEqual(await Ledger.find().sort('blockNumber').lean(), state);
  assert.equal(await AidLog.countDocuments(), 3);
  assert.ok(await mongoose.model('DeliveryTracking').exists({ trackingId: first.trackingId }));
  const second = await reset(conn, () => true, root);
  assert.deepEqual(second.after, first.after);
  assert.notEqual(second.trackingId, first.trackingId);
  assert.deepEqual(await User.collection.find().toArray(), users);
  assert.equal(await conn.db.collection('unrelated').countDocuments(), 1);
  assert.equal(await Resource.countDocuments({ distributedQuantity: 2 }), 3);
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  t.after(() => server.close());
  const api = 'http://127.0.0.1:' + server.address().port + '/api/';
  const login = await fetch(api + 'auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: admin.email, password })
  });
  assert.equal(login.status, 200);
  const { token } = await login.json();
  const get = async route => {
    const response = await fetch(api + route, { headers: { Authorization: 'Bearer ' + token } });
    assert.equal(response.status, 200, route);
    return response.json();
  };
  assert.equal((await get('stats')).beneficiaries, 10);
  assert.equal((await get('recovery')).cases.length, 1);
  assert.equal((await get('tracking/' + second.trackingId)).tracking.status, 'PACKED');
  assert.ok((await get('logistics/match')).matches.length > 0);

});
