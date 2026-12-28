import { startSandbox, startupMessage } from './sandbox.mjs';
import process from 'node:process';
import config from './vite.config.js';

const localHosts = ['localhost:5173', '127.0.0.1:5173'];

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
            const message = startupMessage(error);
            server.config.logger.error([message, error.constructor.name, error.code].filter(Boolean).join(' '));
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ message }));
          }
        });
      }
    }
  ]
};
