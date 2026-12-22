import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'out');
const credentialJsDir = path.join(outDir, 'credential_js');
const circomCli = path.join(root, 'node_modules', 'circom', 'cli.js');

fs.mkdirSync(credentialJsDir, { recursive: true });

execFileSync(process.execPath, [
  circomCli,
  path.join(root, 'circuits', 'credential.circom'),
  '-r',
  path.join(outDir, 'credential.r1cs'),
  '-w',
  path.join(credentialJsDir, 'credential.wasm'),
  '-s',
  path.join(outDir, 'credential.sym'),
], {
  cwd: root,
  stdio: 'inherit',
});
