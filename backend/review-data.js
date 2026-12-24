// Native read-only queries avoid Mongoose's automatic collection and index creation.
const { MongoClient } = require('mongoose').mongo;

function reasonsFor(collection, row) {
  const reasons = [];
  const name = typeof row.name === 'string' ? row.name.trim() : '';
  if (!name) reasons.push('missing name');
  else if (!/\p{L}/u.test(name) ||
           /^(?:test(?: user| family| household)?|dummy|asdf|qwerty|unknown|n\/a|null|undefined)[\s\d_-]*$/i.test(name) ||
           /^(.)\1{3,}$/u.test(name)) reasons.push('possible placeholder name');

  if (collection === 'beneficiaries') {
    if (!row.registeredBy) reasons.push('missing registration owner');
    if (!Number.isSafeInteger(row.familySize) || row.familySize < 1) reasons.push('invalid household size');
    if (row.dependents != null && (!Number.isSafeInteger(row.dependents) ||
        row.dependents < 0 || row.dependents > row.familySize)) reasons.push('invalid dependent count');
    if (row.status === 'active' && row.duplicateReview?.status === 'duplicate') reasons.push('conflicting duplicate status');
  } else {
    if (!row.emailPresent) reasons.push('missing email');
    if (!row.role) reasons.push('missing role');
  }
  return reasons;
}

async function review(db, emit, showNames = false) {
  const fields = {
    beneficiaries: { name: 1, registrationDate: 1, registeredBy: 1, familySize: 1,
      dependents: 1, status: 1, 'duplicateReview.status': 1 },
    users: { name: 1, createdAt: 1, role: 1,
      emailPresent: { $regexMatch: { input: { $convert: { input: '$email', to: 'string', onNull: '', onError: '' } }, regex: /\S/ } } }
  };
  for (const [collection, projection] of Object.entries(fields)) {
    let scanned = 0;
    let flagged = 0;
    for await (const row of db.collection(collection).find({}, { projection })) {
      scanned++;
      const reasons = reasonsFor(collection, row);
      if (!reasons.length) continue;
      flagged++;
      emit({ collection, id: row._id, date: row.registrationDate || row.createdAt, reasons,
        ...(showNames ? { name: row.name } : {}) });
    }
    emit({ collection, scanned, flagged });
  }
}

module.exports = { review, reasonsFor };
if (require.main === module) {
  require('dotenv').config({ path: require('node:path').join(__dirname, '.env'), quiet: true });
  async function run() {
    const uri = process.env.MONGO_URI;
    if (!uri || new URL(uri).pathname.length < 2) throw new Error('Missing database name');
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    try {
      await client.connect();
      await review(client.db(), row => console.log(JSON.stringify(row)), process.argv.includes('--show-names'));
    } finally {
      await client.close();
    }
  }
  run().catch(() => {
    console.error('Review failed. Check MONGO_URI, the database name, network access and read permissions.');
    process.exitCode = 1;
  });
}
