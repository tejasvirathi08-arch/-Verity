import { spawnSync } from 'node:child_process';
import { mkdirSync, openSync, closeSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
mkdirSync(root + 'out', { recursive: true });
const log = openSync(root + 'out/proof_debug.log', 'w');
try {
  const result = spawnSync(process.platform === 'win32' ? 'cmd.exe' : 'npm',
    process.platform === 'win32' ? ['/d', '/c', 'npm.cmd run demo'] : ['run', 'demo'],
    { cwd: root, stdio: ['ignore', log, log] });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  closeSync(log);
  console.log('See out/proof_debug.log for demo output.');
}
