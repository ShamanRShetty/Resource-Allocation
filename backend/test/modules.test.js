const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const { readEnvironment } = require('../src/config/environment.cts');
const { ready } = require('../src/shared/database/connection');

process.env.JWT_SECRET = randomUUID();

async function client(t, app) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return async (path, status, { body, token, raw, requestId = randomUUID() } = {}) => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method: body || raw ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Request-ID': requestId,
        ...(token && { Authorization: 'Bearer ' + token })
      },
      body: raw || JSON.stringify(body)
    });
    const data = await response.json();
    assert.equal(response.status, status, path + ' ' + data.message);
    assert.equal(response.headers.get('x-request-id'), requestId);
    if (status >= 400) {
      assert.equal(data.requestId, requestId);
      assert.equal(data.success, false);
      assert.ok(data.code && data.message);
    }
    return data;
  };
}

test('configuration rejects invalid settings without exposing values', () => {
  const env = { JWT_SECRET: randomUUID(), MONGO_URI: 'mongodb://localhost:27018/test' };
  assert.equal(readEnvironment(env).PORT, 5000);
  assert.throws(() => readEnvironment({}), /MONGO_URI.*JWT_SECRET/);
  assert.throws(() => readEnvironment({ ...env, PORT: '70000' }), /PORT/);
  assert.throws(() => readEnvironment({ ...env, FACE_MATCH_STRONG: '0.9' }), /FACE_MATCH_WEAK/);
  assert.throws(() => readEnvironment({ ...env, MONGO_URI: env.JWT_SECRET }), {
    message: 'Invalid configuration for MONGO_URI'
  });
});

test('liveness is independent of readiness and parser errors are safe', async (t) => {
  const call = await client(t, createApp());
  assert.equal((await call('health', 200)).success, true);
  assert.equal((await call('ready', 503)).ready, false);
  const standalone = {
    readyState: 1,
    db: { admin: () => ({ command: async () => ({ isWritablePrimary: true }) }) }
  };
  assert.equal(await ready(standalone), false);
  const malformed = await call('auth/login', 400, { raw: '{"privateInput":' });
  assert.doesNotMatch(JSON.stringify(malformed), /privateInput|SyntaxError/);
  await call('missing', 404);
  await call('auth/me', 401);
});

test('feature modules share transactions, authorization and replay receipts', async (t) => {
  const dbName = 'rh_modules_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27018/?directConnection=true', {
    dbName,
    serverSelectionTimeoutMS: 4000
  });
  t.after(async () => {
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const call = await client(t, createApp());
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const User = require('../src/modules/auth/User.model');
  const Resource = require('../src/modules/inventory/Resource.model');
  const Ledger = require('../src/modules/audit/Ledger.model');
  assert.equal(require('../models/User'), User);
  const biometric = require('../utils/biometric');
  assert.equal(biometric.areModelsLoaded(), false);
  const first = biometric.loadModels();
  assert.equal(first, biometric.loadModels());
  assert.equal(await first, true);
  assert.equal(biometric.areModelsLoaded(), true);
  assert.equal((await call('ready', 200)).ready, true);
  const account = {
    name: 'Test operator',
    email: 'test@example.invalid',
    password: randomUUID(),
    role: 'admin'
  };
  const operator = await User.create(account);
  const token = operator.getSignedJwtToken();

  await t.test(
    'auth rejects malformed credentials and public staff creation, checks disabled users',
    async () => {
      await call('auth/login', 400, { body: { email: {}, password: randomUUID() } });
      await call('auth/signup', 400, { body: account });
      await call('auth/login', 401, { body: { ...account, password: randomUUID() } });
      const result = await call('auth/login', 200, { body: account });
      assert.ok(result.token);
      assert.equal(result.user.password, undefined);
      await User.updateOne({ _id: operator.id }, { isActive: false });
      await call('auth/me', 403, { token: result.token });
      await User.updateOne({ _id: operator.id }, { isActive: true });
    }
  );

  const record = { recordType: 'beneficiary', offlineId: randomUUID(), data: { name: 'Example Household' } };
  const post = (path, body, status = 201) => call(path, status, { token, body });
  const sync = async (records) => (await post('sync/upload', { records:records.map(r=>r&&({...r,owner:operator.id,scope:'legacy'})) }, 200)).results;
  await t.test('registration rejects malformed identifiers and face captures before writing', async () => {
    await post('beneficiaries', { name: 'Invalid', nationalId: {} }, 400);
    await post('beneficiaries', { name: 'Invalid', biometric: { faceImageData: 'invalid' } }, 400);
    assert.equal(await mongoose.model('Beneficiary').countDocuments(), 0);
  });
  const registered = await post('beneficiaries', { ...record.data, offlineId: record.offlineId });
  const beneficiaryId = registered.beneficiary._id;
  assert.equal(registered.beneficiary.biometric, undefined);

  await t.test('sync preserves partial outcomes, actor ownership and direct registration IDs', async () => {
    await post('sync/upload', { records: Array(101).fill(record) }, 400);
    const loss = {
      offlineId: randomUUID(),
      recordType: 'loss',
      data: { beneficiaryId, type: 'home_damaged', description: 'Flood' }
    };
    const outcome = await sync([record, null, loss, loss]);
    assert.equal(outcome.failed.length, 1);
    assert.equal(outcome.success.length, 1);
    assert.deepEqual(
      outcome.duplicates.map((row) => row.existingId),
      [beneficiaryId, outcome.success[0].createdId]
    );
    const other = await User.create({ ...account, email: 'other@example.invalid', role: 'field_worker' });
    const replay = await call('sync/upload', 200, {
      token: other.getSignedJwtToken(),
      body: { records: [{...record,owner:operator.id,scope:'legacy'}] }
    });
    assert.equal(replay.results.duplicates.length, 0);
    assert.equal(replay.results.failed.length, 1);
    assert.equal(await mongoose.model('Beneficiary').countDocuments(), 1);
  });

  await t.test('distribution rolls back stock on audit failure and replay commits only once', async () => {
    const { donation } = await post('donations/create', {
      name: 'Water',
      type: 'water',
      quantity: 5,
      unit: 'L',
      unitValue: 1
    });
    const item = { resourceId: donation._id, quantity: 2 };
    const body = { beneficiaryId, items: [item], verificationMethod: 'manual', notes: 'Confirmed receipt' };
    await post('aid/distribute', { ...body, items: [{ ...item, quantity: 0 }] }, 400);
    const append = Ledger.addBlock;
    try {
      Ledger.addBlock = async () => {
        throw new Error('internal audit failure');
      };
      const failure = await post('aid/distribute', body, 500);
      assert.doesNotMatch(JSON.stringify(failure), /internal audit failure/);
    } finally {
      Ledger.addBlock = append;
    }
    assert.equal((await Resource.findById(item.resourceId)).availableQuantity, 5);
    assert.equal(await mongoose.model('AidLog').countDocuments(), 0);
    const entry = { offlineId: randomUUID(), recordType: 'aid_log', data: body };
    const result = await sync([entry, entry]);
    assert.equal(result.success.length, 1);
    assert.equal(result.duplicates[0].existingId, result.success[0].createdId);
    assert.equal((await Resource.findById(item.resourceId)).availableQuantity, 3);
    assert.equal(await mongoose.model('AidLog').countDocuments(), 1);
    assert.equal((await Ledger.verifyChain()).valid, true);
  });
});

test('compatibility imports expose the same services, routes and model constructors', () => {
  const { register } = require('../src/modules/households/beneficiary.service');
  const { distribute } = require('../src/modules/distribution/aid.service');
  assert.equal(require('../controllers/beneficiaryController').registerRecord, register);
  assert.equal(require('../controllers/aidController').distributeRecord, distribute);
  assert.equal(
    require('../routes/recovery').report,
    require('../src/modules/recovery/recovery.service').report
  );
  assert.equal(require('../routes/priority'), require('../src/modules/allocation/priority.routes'));
  assert.equal(require('../models/Ledger'), require('../src/modules/audit/Ledger.model'));
  assert.equal(require('../jobs/cronScheduler'), require('../src/workers/cronScheduler'));
  assert.equal(require('../utils/relief').transaction, require('../src/shared/database/relief').transaction);
});
