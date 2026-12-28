// Local demonstration only. This server never connects to the configured production database.
const mongoose = require('mongoose');
const express = require('express');
const path = require('node:path');
const User = require('./models/User');
const api = require('./server');

async function createDemoApi(testName, uri = 'mongodb://127.0.0.1:27018/?directConnection=true') {
  if (!/^mongodb:\/\/127\.0\.0\.1:\d+\/(?:\?|$)/.test(uri)) throw Error('Loopback database required');
  if (process.env.LOCAL_DEMO !== 'true' || process.env.NODE_ENV === 'production')
    throw Error('Local demo disabled');
  const dbName = testName && /^relief_test_[a-f0-9]+$/.test(testName) ? testName : 'resilience_demo';
  await mongoose.connect(uri, { dbName });
  const { accounts } = await require('./demoAccounts').provision();
  const demo = express();
  demo.post('/api/demo/:name', async (req, res) => {
    if (
      !['localhost:5173', '127.0.0.1:5173'].includes(req.get('host')) ||
      req.get('origin') !== 'http://' + req.get('host') ||
      !Object.hasOwn(accounts, req.params.name)
    )
      return res.sendStatus(403);
    const user = await User.findOne({
      _id: accounts[req.params.name].user.id,
      role: accounts[req.params.name].user.role,
      isActive: true
    }).select('+factor');
    if (!user || user.factor) return res.sendStatus(403);
    res
      .set('Cache-Control', 'no-store')
      .json({ success: true, token: user.getSignedJwtToken(), user: user.getPublicProfile() });
  });
  demo.use((req, res, next) => (req.path.startsWith('/api/') ? api(req, res) : next()));
  return demo;
}

async function start(testName) {
  const demo = await createDemoApi(testName);
  const dist = path.resolve(
    __dirname,
    mongoose.connection.name === 'resilience_demo' ? '../frontend/dist' : '../frontend/dist-roles'
  );
  demo.use(express.static(dist));
  demo.use((_req, res) => res.sendFile(path.join(dist, 'index.html')));
  return demo.listen(5173, '127.0.0.1', () => console.log('ResilienceHub local demo ready on port 5173'));
}
module.exports = start;
module.exports.createDemoApi = createDemoApi;
if (require.main === module)
  start().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
