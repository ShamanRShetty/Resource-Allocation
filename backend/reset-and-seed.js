// Run with node reset-and-seed.js. Never called by application startup.
const mongoose = require('mongoose');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const readline = require('node:readline/promises');
const { pipeline } = require('node:stream/promises');
const { seedRelief } = require('./seed');
const User = require('./models/User');
const Ledger = require('./models/Ledger');
const Program = require('./models/RecoveryProgram');
const Delivery = require('./models/DeliveryTracking');

// Explicit allowlist. Never drop a database, remove indexes or write to users.
const collections = ['beneficiaries', 'resources', 'aidlogs', 'losses', 'recoveryprograms',
  'deliverytrackings', 'syncqueues', 'ledgers'];

class ResetError extends Error {}

async function counts(db, session) {
  const result = {};
  for (const name of collections) {
    result[name] = await db.collection(name).countDocuments({}, { session });
  }
  return result;
}

async function backup(db, session, directory, expected) {
  // A directory of raw BSON streams can be restored with mongorestore.
  for (const name of collections) {
    if (!expected[name]) continue;
    const cursor = db.collection(name).find({}, { session, raw: true });
    const file = fs.createWriteStream(path.join(directory, name + '.bson'), {
      flags: 'wx', mode: 0o600, flush: true
    });
    let copied = 0;
    await pipeline(async function* () {
      for await (const document of cursor) {
        if (!Buffer.isBuffer(document)) throw new ResetError('Expected raw BSON for backup.');
        copied++;
        yield document;
      }
    }, file);
    if (copied !== expected[name]) throw new ResetError('Backup count mismatch.');
  }
  fs.writeFileSync(path.join(directory, 'counts.json'), JSON.stringify(expected, null, 2), { mode: 0o600 });
}

async function reset(connection, confirm, backupRoot = os.homedir()) {
  const { db, name } = connection;
  if (['local', 'admin', 'config'].includes(name)) throw new ResetError('Choose the application database.');
  const before = await counts(db);
  const userCount = await User.countDocuments();
  if (!await User.exists({ role: 'admin', isActive: { $ne: false } })) {
    throw new ResetError('No active administrator found. Check the database name in MONGO_URI.');
  }
  if (!await confirm({ name, before, userCount })) return null;

  return connection.transaction(async session => {
    const snapshot = await counts(db, session);
    if (collections.some(key => snapshot[key] !== before[key])) {
      throw new ResetError('Data changed since preview. Stop all writers and retry.');
    }
    const users = await User.find({ isActive: { $ne: false } }).select('_id role').sort('_id');
    const admin = users.find(user => user.role === 'admin');
    if (!admin) throw new ResetError('Administrator unavailable.');
    const directory = fs.mkdtempSync(path.join(backupRoot, 'resilience-backup-'));
    await backup(db, session, directory, before);
    console.log('Backup saved in', directory);
    for (const key of collections) {
      if (!before[key]) continue;
      const result = await db.collection(key).deleteMany({}, { session });
      if (result.deletedCount !== before[key]) throw new ResetError('Record count changed during reset.');
    }
    await seedRelief(users);
    await Program.create({ name: 'Sample housing support', service: 'housing', createdBy: admin.id });
    const household = await mongoose.model('Beneficiary').findOne({ aidReceived: false });
    const origin = { type: 'Point', coordinates: [85.8245, 20.2961] };
    const shipment = new Delivery({
      trackingId: Delivery.generateTrackingId(), beneficiary: household.id,
      statusHistory: [{ status: 'PACKED', updatedBy: admin.id }],
      origin, currentLocation: origin, destination: household.location,
      priority: household.priorityLevel
    });
    shipment.totalDistance = shipment.calculateDistance(origin.coordinates, household.location.coordinates);
    shipment.distanceRemaining = shipment.totalDistance;
    shipment.estimatedDuration = Math.ceil(shipment.totalDistance / 40 * 60);
    shipment.eta = new Date(Date.now() + shipment.estimatedDuration * 60000);
    shipment.lastLocationUpdate = new Date();
    await shipment.save();
    const after = await counts(db, session);
    if (after.beneficiaries !== 10 || after.resources !== 5 || after.aidlogs !== 3 ||
        after.losses !== 1 || after.recoveryprograms !== 1 || after.deliverytrackings !== 1 ||
        after.syncqueues !== 0 || !after.ledgers || !(await Ledger.verifyChain()).valid ||
        await User.countDocuments() !== userCount) {
      throw new ResetError('Seed verification failed.');
    }
    return { after, trackingId: shipment.trackingId, directory };
  }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
}

async function main() {
  require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
  const uri = process.env.MONGO_URI?.trim();
  if (!uri) throw new ResetError('Set MONGO_URI in backend/.env.');
  await mongoose.connect(uri, { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 10000 });
  const result = await reset(mongoose.connection, async ({ name, before, userCount }) => {
    console.log('Target:', mongoose.connection.host, '/', name);
    console.table(before);
    console.log('Keeping all', userCount, 'login accounts. Replacing ALL records listed above, including audit history.');
    console.log('Stop the app and sync pending records first. The local BSON backup contains private data.');
    if (process.argv.includes('--preview')) return false;
    if (process.argv.length !== 2 || !process.stdin.isTTY) throw new ResetError('Run interactively without arguments or use --preview.');
    const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      const phrase = 'RESET ' + name;
      return await prompt.question('Type "' + phrase + '" to proceed, or Enter to cancel: ') === phrase;
    } finally {
      prompt.close();
    }
  });
  if (!result) return console.log('No changes made.');
  console.table(result.after);
  console.log('Reset complete. Sample tracking ID:', result.trackingId);
  console.log('Restart the website and sign in with your existing account.');
}

module.exports = reset;
if (require.main === module) {
  main().catch(error => {
    console.error(error instanceof ResetError ? error.message :
      'Reset failed. Check MongoDB connectivity, database read/write permissions and disk space. Code:', error.code || error.name);
    process.exitCode = 1;
  }).finally(() => mongoose.disconnect());
}
