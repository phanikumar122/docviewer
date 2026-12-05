import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const ENGINE_URL = 'http://127.0.0.1:8787';

/** Run a child process and forward terminal shutdown without reporting it as a failure. */
export function runChildProcess(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, stdio: 'inherit', windowsHide: true });
    let shutdownRequested = false;
    const forward = (signal) => {
      shutdownRequested = true;
      child.kill(signal);
    };
    const onInterrupt = () => forward('SIGINT');
    const onTerminate = () => forward('SIGTERM');
    process.on('SIGINT', onInterrupt);
    process.on('SIGTERM', onTerminate);
    const cleanup = () => {
      process.off('SIGINT', onInterrupt);
      process.off('SIGTERM', onTerminate);
    };
    child.once('error', (error) => { cleanup(); reject(error); });
    child.once('exit', (code, signal) => {
      cleanup();
      if (code === 0 || shutdownRequested) resolve();
      else reject(new Error(`${command} exited with ${signal ?? `code ${code}`}.`));
    });
  });
}

/** A missing installation is optional; an incomplete installation is an error. */
export function enginePython(serverDir, platform = process.platform) {
  const venv = join(serverDir, '.venv');
  if (!existsSync(venv)) return null;
  const python = platform === 'win32'
    ? join(venv, 'Scripts', 'python.exe')
    : join(venv, 'bin', 'python');
  if (!existsSync(python)) {
    throw new Error(`Engine virtualenv exists but its Python interpreter is missing: ${python}. Recreate server/.venv and run pnpm engine.`);
  }
  return python;
}

async function healthy(url, timeoutMs = 1000) {
  try {
    const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(timeoutMs) });
    const body = await response.json();
    return response.ok && body?.ok === true && body?.engine === 'pymupdf';
  } catch {
    return false;
  }
}

/** Start one shared E2E engine, surfacing crashes and failed health checks. */
export async function startLocalEngine({ serverDir, url = ENGINE_URL, timeoutMs = 20_000 }) {
  if (await healthy(url)) {
    console.info(`[engine] Reusing healthy local engine at ${url}.`);
    return { available: true };
  }
  const python = enginePython(serverDir);
  if (!python) {
    console.warn('[engine] server/.venv is absent; optional engine E2E tests will be skipped. Run pnpm engine once to install it.');
    return { available: false };
  }

  const child = spawn(python, ['app.py'], {
    cwd: serverDir,
    env: { ...process.env, PYTHONUNBUFFERED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let output = '';
  let spawnError;
  const capture = (chunk) => { output = (output + chunk.toString()).slice(-16_000); };
  child.stdout.on('data', capture);
  child.stderr.on('data', capture);
  child.on('error', (error) => { spawnError = error; });
  const exited = new Promise((resolve) => {
    child.once('exit', resolve);
    child.once('error', resolve);
  });
  const stopped = () => spawnError || child.exitCode !== null || child.signalCode !== null;
  const stop = async () => {
    if (stopped()) return;
    child.kill('SIGTERM');
    let timer;
    await Promise.race([
      exited,
      new Promise((resolve) => { timer = setTimeout(resolve, 3000); }),
    ]);
    clearTimeout(timer);
    if (!stopped()) {
      child.kill('SIGKILL');
      await exited;
    }
  };

  const deadline = Date.now() + timeoutMs;
  try {
    while (Date.now() < deadline) {
      if (stopped()) {
        const reason = spawnError?.message ?? `exit code ${child.exitCode ?? child.signalCode}`;
        throw new Error(`process stopped with ${reason}`);
      }
      if (await healthy(url, Math.max(1, Math.min(1000, deadline - Date.now())))) {
        console.info(`[engine] Started healthy local engine at ${url}.`);
        return { available: true, stop };
      }
      // Poll the readiness condition; exit events interrupt the poll immediately.
      let timer;
      await Promise.race([
        exited,
        new Promise((resolve) => { timer = setTimeout(resolve, Math.min(100, Math.max(1, deadline - Date.now()))); }),
      ]);
      clearTimeout(timer);
    }
    throw new Error(`health endpoint ${url}/api/health did not become ready within ${timeoutMs}ms`);
  } catch (error) {
    await stop();
    throw new Error(`Local engine startup failed: ${error.message}\n${output.trim() || '(No engine output.)'}\nRun pnpm engine to diagnose or repair the installation.`, { cause: error });
  }
}
