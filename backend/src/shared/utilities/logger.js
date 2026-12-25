// Pass only event metadata. Never serialize a request, a URL, a payload or a raw error.
function log(event, fields = {}, level = 'info') {
  const record = { timestamp: new Date().toISOString(), level, event, ...fields };
  const stream = level === 'error' ? process.stderr : process.stdout;
  stream.write(JSON.stringify(record) + '\n');
}
module.exports = log;
