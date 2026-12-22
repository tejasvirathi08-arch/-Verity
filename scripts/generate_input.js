import fs from 'node:fs';
import path from 'node:path';
import { buildEddsa, buildBabyjub, buildPoseidon } from 'circomlibjs';

const outDir = path.resolve('out');
fs.mkdirSync(outDir, { recursive: true });

const eddsa = await buildEddsa();
const babyJub = await buildBabyjub();
const poseidon = await buildPoseidon();
const F = babyJub.F;

const privateKey = Buffer.from(
  '0001020304050607080900010203040506070809000102030405060708090001',
  'hex'
);

const pubKey = eddsa.prv2pub(privateKey);
const age = 21;
const stateCode = 12;
const income = 35000;
const nonce = 7;

const msg = poseidon([age, stateCode, income, nonce]);
const sig = eddsa.signPoseidon(privateKey, msg);

const toStringSafe = (value) => {
  if (typeof value === 'bigint') return value.toString();
  if (Array.isArray(value)) return value.map(toStringSafe);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toStringSafe(v)]));
  }
  return value;
};

const serialized = toStringSafe({
  issuerPubKeyX: F.toObject(pubKey[0]),
  issuerPubKeyY: F.toObject(pubKey[1]),
  R8x: F.toObject(sig.R8[0]),
  R8y: F.toObject(sig.R8[1]),
  S: sig.S,
  age,
  stateCode,
  income,
  nonce,
});

fs.writeFileSync(path.join(outDir, 'input.json'), JSON.stringify(serialized, null, 2));
console.log('Generated proof input at out/input.json');
console.log(JSON.stringify(serialized, null, 2));
