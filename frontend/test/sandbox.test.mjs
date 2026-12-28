import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installedMongo, startupMessage } from '../sandbox.mjs';

test('Windows discovers Community Server outside PATH and respects an explicit choice', t => {
  const root = mkdtempSync(join(tmpdir(), 'role-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { ProgramFiles: root };
  assert.equal(installedMongo(env, 'win32'), undefined);
  for (const version of ['7.0', '8.0']) {
    const bin = join(root, 'MongoDB', 'Server', version, 'bin');
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, 'mongod.exe'), '');
  }
  assert.equal(installedMongo(env, 'win32'), join(root, 'MongoDB', 'Server', '8.0', 'bin', 'mongod.exe'));
  assert.equal(installedMongo({ ...env, MONGOMS_SYSTEM_BINARY: 'custom' }, 'win32'), 'custom');
});

test('errors suggest distinct fixes without returning raw errors', () => {
  class DownloadError extends Error {}
  const message = startupMessage(new DownloadError('private info'));
  assert.match(message, /fastdl/);
  assert.doesNotMatch(message, /private info/);
  assert.match(startupMessage(Object.assign(new Error(), { code: 'MODULE_NOT_FOUND' })), /backend ci/);
  assert.match(startupMessage(new SyntaxError()), /Node.js 24/);
});
