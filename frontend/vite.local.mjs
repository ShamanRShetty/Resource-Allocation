import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import process from 'node:process';
import config from './vite.config.js';

const require = createRequire(import.meta.url);
const localHosts = ['localhost:5173', '127.0.0.1:5173'];

async function startSandbox() {
  const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
  const replica = await MongoMemoryReplSet.create({
    replSet: { count: 1, ip: '127.0.0.1', storageEngine: 'wiredTiger' }
  });
  try {
    // This Vite process never shares a signing key or connection with the regular API.
    process.env.LOCAL_DEMO = 'true';
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    const demo = require('../backend/demo.js');
    const name = 'relief_test_' + randomUUID().replaceAll('-', '');
    const api = await demo.createDemoApi(name, replica.getUri());
    return { api, stop: () => replica.stop() };
  } catch (error) {
    await replica.stop();
    throw error;
  }
}

export default {
  ...config,
  server: { ...config.server, host: '127.0.0.1', strictPort: true, cors: false },
  plugins: [
    ...config.plugins,
    {
      name: 'isolated-test-roles',
      apply: 'serve',
      config: () => ({ define: { 'import.meta.env.LOCAL_ROLES': 'true' } }),
      configureServer(server) {
        let pending;
        server.httpServer.once('close', () => pending?.then(s => s.stop()).catch(() => {}));
        server.middlewares.use(async (req, res, next) => {
          if (!req.url.startsWith('/api/local-test/')) return next();
          const { host, origin } = req.headers;
          if (!localHosts.includes(host) || !['127.0.0.1', '::1'].includes(req.socket.remoteAddress) ||
              (origin && origin !== 'http://' + host) || process.env.NODE_ENV === 'production') {
            res.writeHead(403).end();
            return;
          }
          if (!pending && !req.url.startsWith('/api/local-test/demo/')) {
            res.writeHead(401).end();
            return;
          }
          try {
            pending ??= startSandbox().catch(error => {
              pending = undefined;
              throw error;
            });
            const { api } = await pending;
            req.url = req.url.replace('/api/local-test/', '/api/');
            api(req, res);
          } catch (error) {
            server.config.logger.error('Test roles unavailable: ' + error.name);
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ message: 'Could not start the test database. Check your internet connection and backend dependencies, then retry.' }));
          }
        });
      }
    }
  ]
};
