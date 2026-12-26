// Native driver only. No app startup, automatic index creation or inherited MONGO_URI.
const { MongoClient } = require('mongoose').mongo;
const collections = [
  'beneficiaries',
  'resources',
  'aidlogs',
  'losses',
  'recoveryprograms',
  'deliverytrackings',
  'syncqueues'
];
async function migrate(db, apply = false) {
  const report = { version: 3, mode: apply ? 'apply' : 'dry-run', collections: {} };
  for (const name of collections) {
    const collection = db.collection(name);
    const eligible = {
      legacyScope: { $exists: false },
      organization: { $exists: false },
      disaster: { $exists: false }
    };
    const pending = await collection.countDocuments(eligible);
    const total = await collection.countDocuments();
    const fields = { legacyScope: { version: 3, organization: null, disaster: null, state: 'unassigned' } };
    // Never guess a live tenant from free-text organization names or coordinates.
    const set = { legacyScope: { $literal: fields.legacyScope } };
    if (name === 'beneficiaries')
      set.householdId = {
        $cond: [
          { $eq: [{ $type: '$householdId' }, 'missing'] },
          { $concat: ['legacy-', { $toString: '$_id' }] },
          '$householdId'
        ]
      };
    const modified =
      apply && pending ? (await collection.updateMany(eligible, [{ $set: set }])).modifiedCount : 0;
    report.collections[name] = { total, pending, skipped: total - pending, modified };
  }
  return report;
}
async function run() {
  const [mode = '--dry-run', ...extra] = process.argv.slice(2);
  const uri = process.env.MIGRATION_URI;
  const name = process.env.MIGRATION_DATABASE;
  if (
    extra.length ||
    !['--dry-run', '--apply'].includes(mode) ||
    !uri ||
    !name ||
    !/^[\w-]+$/.test(name) ||
    ['admin', 'local', 'config'].includes(name) ||
    (mode === '--apply' && process.env.CONFIRM_MIGRATION !== name)
  )
    throw Error();
  const client = new MongoClient(uri);
  try {
    await client.connect();
    console.log(JSON.stringify(await migrate(client.db(name), mode === '--apply'), null, 2));
  } finally {
    await client.close();
  }
}
if (require.main === module)
  run().catch(() => {
    console.error(
      'Migration stopped. Check target, confirmation and database access. Re-run dry-run before resuming.'
    );
    process.exitCode = 1;
  });
module.exports = { migrate };
