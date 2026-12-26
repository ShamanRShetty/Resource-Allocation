// Local demonstration only. This server never connects to the configured production database.
const mongoose = require('mongoose');
const express = require('express');
const path = require('node:path');
const User = require('./models/User');
const api = require('./server');

async function start() {
  if (process.env.LOCAL_DEMO !== 'true' || process.env.NODE_ENV === 'production')
    throw Error('Local demo disabled');
  await mongoose.connect('mongodb://127.0.0.1:27018/resilience_demo?directConnection=true');
  const accounts = [
    ['field', 'field_worker'],
    ['admin', 'admin'],
    ['ngo', 'ngo'],
    ['donor', 'donor']
  ];
  for (const [name, role] of accounts) {
    const email = name + '@test.com';
    if (!(await User.exists({ email }))) {
      await User.create({ name: 'Demo ' + name, email, role, password: require('node:crypto').randomUUID() });
    }
  }
  const demo = express();
  demo.post('/api/demo/:name', async (req, res) => {
    if (
      !['localhost:5173', '127.0.0.1:5173'].includes(req.get('host')) ||
      req.get('origin') !== 'http://' + req.get('host') ||
      !accounts.some(([n]) => n === req.params.name)
    )
      return res.sendStatus(403);
    const user = await User.findOne({ email: req.params.name + '@test.com', isActive: true }).select(
      '+factor'
    );
    if (!user || user.factor) return res.sendStatus(403);
    res
      .set('Cache-Control', 'no-store')
      .json({ success: true, token: user.getSignedJwtToken(), user: user.getPublicProfile() });
  });
  const dist = path.resolve(__dirname, '../frontend/dist');
  demo.use((req, res, next) => (req.path.startsWith('/api/') ? api(req, res) : next()));
  demo.use(express.static(dist));
  demo.use((_req, res) => res.sendFile(path.join(dist, 'index.html')));
  demo.listen(5173, '127.0.0.1', () => console.log('ResilienceHub local demo ready on port 5173'));
}
start().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
