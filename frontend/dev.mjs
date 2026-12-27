import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import config from './vite.config.js';

export async function startDev(testName) {
  if (process.env.NODE_ENV === 'production') throw Error('Local demo disabled');
  process.env.LOCAL_DEMO = 'true';
  process.env.VITE_DEMO = 'true';
  process.env.VITE_API_URL = '/api';
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const { default: demo } = await import('../backend/demo.js');
  const api = await demo.createDemoApi(testName);
  const server = await createServer({
    ...config,
    configFile: false,
    root: fileURLToPath(new URL('.', import.meta.url)),
    // Keep demo sessions and API calls on the same loopback origin.
    server: { host: '127.0.0.1', port: 5173, strictPort: true, cors: false },
    plugins: [
      ...config.plugins,
      {
        name: 'local-role-api',
        configureServer(vite) {
          vite.middlewares.use(api);
        }
      }
    ]
  });
  await server.listen();
  console.log('Choose a local test role at http://127.0.0.1:5173/login');
  return server;
}

if (import.meta.main) {
  startDev().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
