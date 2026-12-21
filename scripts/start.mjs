// `npm start` (or double-click "Skill Circuits.command" on a Mac): installs
// dependencies if they're missing or out of date (e.g. after a git pull), then
// starts the app and opens it in the browser.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mtime = (p) => (existsSync(join(root, p)) ? statSync(join(root, p)).mtimeMs : 0);

if (mtime('package-lock.json') > mtime('node_modules/.package-lock.json')) {
  console.log('Installing dependencies (first run or after an update)...');
  const r = spawnSync('npm install', { cwd: root, stdio: 'inherit', shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const vite = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), '--open'], { cwd: root, stdio: 'inherit' });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => vite.kill(sig));
vite.on('exit', (code) => process.exit(code ?? 0));
