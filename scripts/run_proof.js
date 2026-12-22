import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'out');
const credentialJsDir = path.join(outDir, 'credential_js');
const snarkjsCli = path.join(root, 'node_modules', 'snarkjs', 'build', 'cli.cjs');

function run(args, label) {
  console.log(`RUN ${label}: ${args.join(' ')}`);
  execFileSync(process.execPath, [snarkjsCli, ...args], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });
  console.log(`OK ${label}`);
}

for (const file of [
  path.join(outDir, 'credential.r1cs'),
  path.join(outDir, 'verification_key.json'),
  path.join(outDir, 'credential.zkey'),
  path.join(credentialJsDir, 'credential.wasm'),
  path.join(outDir, 'input.json'),
]) {
  if (!fs.existsSync(file)) {
    throw new Error(`Required proof input is missing: ${path.relative(root, file)}. Run the setup and input-generation steps first.`);
  }
}

run(['wtns', 'calculate', path.join(credentialJsDir, 'credential.wasm'), path.join(outDir, 'input.json'), path.join(outDir, 'witness.wtns')], 'calculate_witness');
run(['wtns', 'check', path.join(outDir, 'credential.r1cs'), path.join(outDir, 'witness.wtns')], 'check_witness');
run(['groth16', 'prove', path.join(outDir, 'credential.zkey'), path.join(outDir, 'witness.wtns'), path.join(outDir, 'proof.json'), path.join(outDir, 'public.json')], 'groth16_prove');
