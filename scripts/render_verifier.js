import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ejs from 'ejs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');
const templatePath = path.join(root, 'node_modules', 'snarkjs', 'templates', 'verifier_groth16.sol.ejs');
const keyPath = path.join(root, 'out', 'verification_key.json');
const outPath = path.join(root, 'contracts', 'Verifier.sol');

const template = fs.readFileSync(templatePath, 'utf8');
const verificationKey = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
const rendered = ejs.render(template, verificationKey);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, rendered, 'utf8');
