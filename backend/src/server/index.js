const { readEnvironment } = require('../config/environment.cts');
const { connect } = require('../shared/database/connection');
const log = require('../shared/utilities/logger');

async function start() {
  require('dotenv').config({ quiet: true });
  let config;
  try {
    config = readEnvironment();
  } catch (error) {
    log('configuration.invalid', { message: error.message }, 'error');
    process.exitCode = 1;
    return;
  }
  const app = require('../app').createApp({ origin: config.FRONTEND_URL });
  const db = await connect(config.MONGO_URI);
  const server = app.listen(config.PORT);
  server.once('listening', () => log('server.listening', { port: config.PORT }));
  server.once('error', async (error) => {
    log('server.listen_failed', { message: error.message, stack: error.stack }, 'error');
    process.exitCode = 1;
    await db.disconnect();
  });

  return server;
}

function run() {
  start().catch((error) => {
    log(
      'server.start_failed',
      { message: error?.message, stack: error?.stack },
      'error'
    );
    process.exitCode = 1;
  });
}


if (require.main === module) run();
module.exports = { start, run };
