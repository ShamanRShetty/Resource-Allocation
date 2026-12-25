// Compatibility entry point for demo.js, external imports and node server.js.
if (require.main === module) require('./src/server').run();
else {
  require('dotenv').config({ quiet: true });
  module.exports = require('./src/app').createApp();
}
