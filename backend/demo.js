// Local demonstration only. This server never connects to the configured production database.
const mongoose = require('mongoose');
const express = require('express');
const path = require('node:path');
const User = require('./models/User');
const api = require('./server');

async function start() {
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
      await User.create({ name: 'Demo ' + name, email, role, password: name + '123' });
    }
  }
  const demo = express();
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
