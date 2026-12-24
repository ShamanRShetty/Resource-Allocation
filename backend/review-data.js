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

async function selectDatabase(client, uri, databaseName) {
  if (databaseName !== undefined) {
    if (!databaseName.trim() || databaseName.startsWith('--')) throw new Error('database-argument');
    return client.db(databaseName.trim());
  }
  // The driver defaults to "test" when the URI omits a database.
  const explicit = /^mongodb(?:\+srv)?:\/\/[^/?]+\/[^/?]/i.test(uri);
  if (explicit) return client.db();
  const names =
    (await client.db().admin().listDatabases({ authorizedDatabases: true, nameOnly: true }))
      .databases.map(item => item.name).filter(name => !['admin', 'local', 'config'].includes(name));
  const matches = [];
  for (const name of names) {
    const db = client.db(name);
    const collections = await db.listCollections(
      { name: { $in: ['beneficiaries', 'users'] } },
      { authorizedCollections: true, nameOnly: true }
    ).toArray();
    if (collections.length === 2) matches.push(db);
  }
  if (matches.length !== 1) {
    throw new Error(matches.length ? 'ambiguous' : 'missing');
  }
  return matches[0];
}

function diagnostic(error, stage) {
  // Driver messages may contain credentials or hostnames. Return only fixed text.
  if (error.message === 'database-argument') return 'Provide the database name after --db.';
  if (error.message === 'ambiguous') return 'Multiple databases match. Specify the database in MONGO_URI before the ? query string.';
  if (error.message === 'missing') return 'No database with both users and beneficiaries was visible. Check the database name and read permissions.';
  if (stage === 'configuration') return 'Invalid MONGO_URI. Check the MongoDB URI format and URL-encode special characters in credentials.';
  const causes = [error, ...Array.from(error.reason?.servers?.values() || [], server => server.error)].filter(Boolean);
  const codes = causes.flatMap(e => [e.code, e.cause?.code]);
  if (codes.includes(18) || causes.some(e => /auth(entication)? failed|bad auth/i.test(e.message))) {
    return 'Authentication failed. Check the Atlas database user, password and authSource.';
  }
  if (codes.includes(8000) && stage === 'database selection') {
    return 'Atlas rejected database discovery (8000). From backend run node review-data.js --db DATABASE_NAME using the name from Atlas Data Explorer.';
  }
  if (codes.includes(13) || causes.some(e => /not authorized|unauthorized/i.test(e.message))) return 'Access denied. Specify the database in MONGO_URI and grant the database user read access to it.';
  if (causes.some(e => /querySrv|queryTxt|getaddrinfo/.test(e.syscall)) || codes.some(c => ['ENOTFOUND', 'EAI_AGAIN'].includes(c))) {
    return 'DNS lookup failed. Check the cluster hostname and DNS service.';
  }
  if (codes.includes('ECONNREFUSED')) return 'Connection refused. Check the MongoDB host, port and firewall.';
  if (error.name === 'MongoServerSelectionError' || codes.includes('ETIMEDOUT')) {
    return 'Server unreachable. Check Atlas IP access, cluster status, TLS and network connectivity.';
  }
  return 'Could not complete ' + stage + (Number.isInteger(error.code) ? ' (MongoDB code ' + error.code + ')' : '') + '.';
}

module.exports = { review, reasonsFor, selectDatabase, diagnostic };
if (require.main === module) {
  require('dotenv').config({ path: require('node:path').join(__dirname, '.env'), quiet: true });
  let stage = 'configuration';
  async function run() {
    const uri = process.env.MONGO_URI?.trim();
    if (!uri) {
      console.error('Review failed. Set MONGO_URI in backend/.env or your local shell. Cloud settings do not transfer to your computer.');
      process.exitCode = 1;
      return;
    }
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    try {
      stage = 'connection';
      await client.connect();
      stage = 'database selection';
      const index = process.argv.indexOf('--db');
      const db = await selectDatabase(client, uri, index === -1 ? undefined : process.argv[index + 1] || '');
      stage = 'record review';
      let scanned = 0;
      await review(db, row => {
        scanned += row.scanned || 0;
        console.log(JSON.stringify(row));
      }, process.argv.includes('--show-names'));
      if (!scanned) console.warn('No registrations found. Check the database name and collection names in Atlas Data Explorer.');
    } finally {
      await client.close();
    }
  }
  run().catch(error => {
    console.error('Review failed. ' + diagnostic(error, stage));
    process.exitCode = 1;
  });
}
