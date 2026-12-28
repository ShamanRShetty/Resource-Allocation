import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, delimiter } from 'node:path';
import process from 'node:process';

const require = createRequire(import.meta.url);

// Reuse the executable only. Never connect to an installed service or its data directory.
export function installedMongo(env = process.env, platform = process.platform) {
  if (env.MONGOMS_SYSTEM_BINARY) return env.MONGOMS_SYSTEM_BINARY;
  const windows = platform === 'win32';
  const executable = windows ? 'mongod.exe' : 'mongod';
  const paths = (env.PATH || '').split(delimiter).filter(Boolean);
  if (windows && env.ProgramFiles) {
    const root = join(env.ProgramFiles, 'MongoDB', 'Server');
    try {
      const versions = readdirSync(root).filter(v => /^(7|8)\.\d+$/.test(v)).sort().reverse();
      paths.push(...versions.map(v => join(root, v, 'bin')));
    } catch {
      // MongoDB is optional. Use the managed download when not installed.
    }
  }
  return paths.map(dir => join(dir, executable)).find(file => existsSync(file));
}

export function startupMessage(error) {
  const kind = error.constructor.name;
  if (error.code === 'MODULE_NOT_FOUND' || error.code === 'ERR_DLOPEN_FAILED')
    return 'A local package is missing or incompatible. From the project root run npm --prefix backend ci and npm --prefix frontend ci --include=dev, then restart Vite.';
  if (error instanceof SyntaxError || error.code === 'ERR_UNKNOWN_FILE_EXTENSION')
    return 'The demo API could not load. Use Node.js 24 and restart the frontend.';
  if (kind === 'DownloadError' || kind === 'Md5CheckFailedError' || /download|archive|unzip/i.test(error.message))
    return 'MongoDB download or verification failed. Check access to fastdl.mongodb.org or install MongoDB Community Server 8.0 locally and restart Vite.';
  if (['EACCES', 'EPERM', 'ENOSPC'].includes(error.code))
    return 'MongoDB needs writable cache and temporary folders with enough free space (' + error.code + ').';
  if (kind === 'BinaryNotFoundError')
    return 'The configured mongod executable was not found. Check MONGOMS_SYSTEM_BINARY and restart Vite.';
  if (kind === 'UnexpectedCloseError' && process.platform === 'win32')
    return 'MongoDB exited during startup. Check the Visual C++ 2015–2022 x64 runtime and the frontend terminal.';
  return 'Test workspace startup failed (' + kind + '). Check the frontend terminal for the failed step.';
}

export async function startSandbox() {
  process.env.LOCAL_DEMO = 'true';
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  // Check backend dependencies before initiating a potentially large download.
  const demo = require('../backend/demo.js');
  process.env.MONGOMS_DOWNLOAD_IGNORE_MISSING_HEADER ??= 'true';
  process.env.MONGOMS_MD5_CHECK = 'true';
  process.env.npm_config_strict_ssl = 'true';
  const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
  const systemBinary = installedMongo();
  const binary = systemBinary ? { systemBinary } : {};
  const replica = await MongoMemoryReplSet.create({
    binary,
    instanceOpts: [{ launchTimeout: 90000 }],
    replSet: { count: 1, ip: '127.0.0.1', storageEngine: 'wiredTiger' }
  });
  try {
    const name = 'relief_test_' + randomUUID().replaceAll('-', '');
    const api = await demo.createDemoApi(name, replica.getUri());
    return { api, stop: () => replica.stop() };
  } catch (error) {
    await replica.stop();
    throw error;
  }
}
