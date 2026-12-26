const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
process.env.JWT_SECRET = randomUUID();
const app = require('../server');
const User = require('../models/User');

test('session, recovery, privilege and second factor controls', async (t) => {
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
  const password = randomUUID();
  const admin = await User.create({
    name: 'Test Supervisor',
    email: 'supervisor@example.invalid',
    role: 'admin',
    password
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

  const { TOTP } = require('otpauth');
  process.env.MFA_KEY = require('crypto').randomBytes(32).toString('base64');
  const jwt = require('jsonwebtoken');
  const get = (path, auth, status) => call(path, undefined, status, 'GET', auth);
  await get('auth/users', '', 401);
  const expired = jwt.sign({ id: admin.id, jti: randomUUID(), v: 0 }, process.env.JWT_SECRET, {
    expiresIn: -1
  });
  await get('auth/me', expired, 401);
  const account = { email: 'invited@example.invalid', name: 'New account', role: 'volunteer' };
  const invite = await call('auth/invitations', account);
  const credentials = { code: invite.code, password: randomUUID() };
  await call('auth/redeem', { ...credentials, password: 'weak' }, 400);
  await call('auth/redeem', { ...credentials, role: 'super_admin' }, 200);
  await call('auth/redeem', credentials, 400);
  const login = await call('auth/login', { email: account.email, password: credentials.password }, 200);
  assert.equal(login.user.role, 'volunteer');
  const guest = login.token;
  await get('auth/users', guest, 403);
  await get('beneficiaries', guest, 403);
  await call('auth/profile', { role: 'admin' }, 403, 'PUT', guest);
  await call('auth/invitations', account, 403, 'POST', guest);
  await call('operations/memberships', {}, 403, 'POST', guest);
  const toggle = 'auth/users/' + login.user.id + '/toggle-active';
  await call(toggle, {}, 200, 'PUT');
  await call(toggle, {}, 200, 'PUT');
  await get('auth/me', guest, 401);
  const reset = await call('auth/users/' + login.user.id + '/reset', {});
  await call('auth/redeem', { code: reset.code, password: randomUUID() }, 200);
  await call('auth/login', { email: account.email, password: credentials.password }, 401);
  const { secret } = await call('auth/mfa/start', { password }, 200);
  const otp = new TOTP({ secret });
  const code = otp.generate();
  await call('auth/mfa/confirm', { password, code }, 200);
  await get('auth/me', token, 401);
  const details = { email: admin.email, password };
  await call('auth/login', details, 401);
  await call('auth/login', { ...details, code }, 401);
  const fresh = await call(
    'auth/login',
    { ...details, code: otp.generate({ timestamp: Date.now() + 30000 }) },
    200
  );
  const events = await get('auth/events', fresh.token, 200);
  assert.ok(events.length);
  assert.ok(!JSON.stringify(events).includes(secret));
  await call('auth/logout', {}, 200, 'POST', fresh.token);
  await get('auth/me', fresh.token, 401);
  for (let i = 0; i < 4; i++) await call('auth/login', {}, 400);
  await call('auth/login', {}, 429);
});
