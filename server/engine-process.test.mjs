import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, linkSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { enginePython, runChildProcess, startLocalEngine } from './engine-process.mjs';

function fixture(t, source) {
  const dir = mkdtempSync(join(tmpdir(), 'docuflow-engine-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  if (source !== undefined) {
    const bin = join(dir, '.venv', process.platform === 'win32' ? 'Scripts' : 'bin');
    mkdirSync(bin, { recursive: true });
    const python = join(bin, process.platform === 'win32' ? 'python.exe' : 'python');
    // A real process in a venv-shaped directory exercises spawn, stderr, exit,
    // health polling and teardown without requiring Python packages.
    try { linkSync(process.execPath, python); } catch { copyFileSync(process.execPath, python); }
    writeFileSync(join(dir, 'app.py'), source);
  }
  return dir;
}

async function freeUrl() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return `http://127.0.0.1:${port}`;
}

test('discovers the Windows virtualenv interpreter', (t) => {
  const dir = fixture(t);
  mkdirSync(join(dir, '.venv', 'Scripts'), { recursive: true });
  writeFileSync(join(dir, '.venv', 'Scripts', 'python.exe'), '');
  assert.equal(enginePython(dir, 'win32'), join(dir, '.venv', 'Scripts', 'python.exe'));
});

test('only an absent virtualenv is optional', (t) => {
  const dir = fixture(t);
  assert.equal(enginePython(dir), null);
  mkdirSync(join(dir, '.venv'));
  assert.throws(() => enginePython(dir), /virtualenv.*interpreter/i);
});

test('treats a child exit after a forwarded interrupt as normal shutdown', () => {
  const moduleUrl = new URL('./engine-process.mjs', import.meta.url).href;
  const childCode = `process.on('SIGINT', () => process.exit(7)); setInterval(() => {}, 1000);`;
  const runnerCode = `import { runChildProcess } from ${JSON.stringify(moduleUrl)};
    setTimeout(() => process.emit('SIGINT'), 100);
    await runChildProcess(process.execPath, ['-e', ${JSON.stringify(childCode)}]);
    process.stdout.write('shutdown complete');`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', runnerCode], {
    encoding: 'utf8',
    timeout: 3000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /shutdown complete/);
});

test('reports child startup errors instead of silently skipping engine tests', async (t) => {
  const dir = fixture(t, "process.stderr.write('MissingDependency: pymupdf\\n'); process.exit(9);");
  await assert.rejects(
    startLocalEngine({ serverDir: dir, url: await freeUrl(), timeoutMs: 2000 }),
    /exit code 9[\s\S]*MissingDependency: pymupdf/,
  );
});

test('fails and stops a process that never becomes healthy', async (t) => {
  const dir = fixture(t, "process.stdout.write('No health endpoint\\n'); setInterval(() => {}, 1000);");
  await assert.rejects(
    startLocalEngine({ serverDir: dir, url: await freeUrl(), timeoutMs: 300 }),
    /health endpoint[\s\S]*No health endpoint/,
  );
});

test('waits for the health contract and stops only the engine it started', async (t) => {
  const url = await freeUrl();
  const port = new URL(url).port;
  const dir = fixture(t, `require('node:http').createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, engine: 'pymupdf' }));
  }).listen(${port}, '127.0.0.1');`);
  const engine = await startLocalEngine({ serverDir: dir, url, timeoutMs: 2000 });
  t.after(() => engine.stop?.());
  assert.equal(engine.available, true);
  assert.equal((await fetch(`${url}/api/health`)).status, 200);
  const reused = await startLocalEngine({ serverDir: fixture(t), url });
  assert.equal(reused.available, true);
  assert.equal(reused.stop, undefined);
  await engine.stop();
  await assert.rejects(fetch(`${url}/api/health`));
});
