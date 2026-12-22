import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
mkdirSync('release',{recursive:true});
copyFileSync('out/credential_js/credential.wasm','release/credential.wasm');
copyFileSync('out/credential.zkey','release/credential.zkey');
copyFileSync('out/verification_key.json','release/verification_key.json');
const {abi,bytecode,deployedBytecode}=JSON.parse(readFileSync('artifacts/contracts/Verifier.sol/Groth16Verifier.json'));
writeFileSync('release/contract.json',JSON.stringify({abi,bytecode,deployedBytecode}));
