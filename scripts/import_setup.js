import { zKey } from 'snarkjs';
import { copyFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

async function main() {
  const { VERITY_PTAU: ptau, VERITY_ZKEY: key } = process.env;
  if (!ptau || !key) throw Error('Provide VERITY_PTAU and VERITY_ZKEY paths');
  if (!await zKey.verifyFromR1cs('out/credential.r1cs',ptau,key,console)) {
    throw Error('The proving key does not match the circuit and parameters');
  }
  const vk = await zKey.exportVerificationKey(key);
  if (resolve(key)!==resolve('out/credential.zkey')) copyFileSync(key,'out/credential.zkey');
  writeFileSync('out/verification_key.json',JSON.stringify(vk,null,2));
  console.log('Imported matching setup files');
}
main().then(()=>process.exit(0),err=>{console.error(err); process.exit(1);});
