const mongoose = require('mongoose');

function connect(uri = process.env.MONGO_URI) {
  return mongoose.connect(uri);
}

async function ready(connection = mongoose.connection) {
  if (connection.readyState !== 1) return false;
  try {
    const hello = await connection.db.admin().command({ hello: 1 }, { timeoutMS: 2000 });
    return Boolean(hello.isWritablePrimary && (hello.setName || hello.msg === 'isdbgrid'));
  } catch {
    return false;
  }
}

module.exports = { connect, ready };
