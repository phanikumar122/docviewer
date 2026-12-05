#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enginePython, runChildProcess } from './engine-process.mjs';

const serverDir = dirname(fileURLToPath(import.meta.url));

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--test')) {
    throw new Error('Usage: node server/run.mjs [--test]');
  }
  let python = enginePython(serverDir);
  if (!python) {
    const candidates = process.platform === 'win32'
      ? [['py', '-3'], ['python'], ['python3']]
      : [['python3'], ['python']];
    const base = candidates.find(([command, ...prefix]) => spawnSync(command, [
      ...prefix, '-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)',
    ], { stdio: 'ignore', windowsHide: true }).status === 0);
    if (!base) throw new Error('Python 3.10 or newer is required. Install Python, then run pnpm engine again.');
    console.info('Creating Python virtualenv in server/.venv …');
    await runChildProcess(base[0], [...base.slice(1), '-m', 'venv', '.venv'], { cwd: serverDir });
    python = enginePython(serverDir);
  }
  // Installing the project uses pyproject.toml as the single dependency source.
  // A failed first install is retried on the next run, even if .venv now exists.
  const installed = spawnSync(python, [
    '-c', "from importlib.metadata import distribution; distribution('docuflow-engine')",
  ], { stdio: 'ignore', windowsHide: true }).status === 0;
  if (!installed) {
    console.info('Installing local engine dependencies from server/pyproject.toml …');
    await runChildProcess(python, ['-m', 'pip', 'install', '-e', '.'], { cwd: serverDir });
  }
  if (args[0] === '--test') {
    await runChildProcess(python, ['-m', 'unittest', 'discover', '-s', '.', '-p', 'test*.py'], { cwd: serverDir });
  } else {
    console.info('DocuFlow engine → http://127.0.0.1:8787 (Ctrl+C to stop)');
    await runChildProcess(python, ['app.py'], { cwd: serverDir });
  }
}

main().catch((error) => {
  console.error(`Engine failed: ${error.message}`);
  process.exitCode = 1;
});
