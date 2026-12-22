import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

mkdirSync('out', { recursive: true });
const prepared = 'out/demo-13-final.ptau';
const run = (...args) => execFileSync(process.execPath,
  ['node_modules/snarkjs/build/cli.cjs', ...args], { stdio: 'inherit' });
const entropy = () => '-e=' + randomBytes(64).toString('hex');

if (process.argv.includes('--keys')) {
  run('groth16', 'setup', 'out/credential.r1cs', prepared, 'out/initial.zkey');
  run('zkey', 'contribute', 'out/initial.zkey', 'out/credential.zkey', entropy());
  run('zkey', 'export', 'verificationkey', 'out/credential.zkey', 'out/verification_key.json');
} else if (!existsSync(prepared)) {
  // Power 13 covers the demo's 5207 constraints. Cache only a completed file.
  run('powersoftau', 'new', 'bn128', '13', 'out/demo-13.ptau');
  run('powersoftau', 'contribute', 'out/demo-13.ptau', 'out/contributed.ptau', entropy());
  run('powersoftau', 'prepare', 'phase2', 'out/contributed.ptau', prepared + '.tmp');
  renameSync(prepared + '.tmp', prepared);
}
