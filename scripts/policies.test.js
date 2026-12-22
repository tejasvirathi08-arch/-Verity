import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { wtns } from 'snarkjs';
import { issuer, randomId } from './issuer.js';

const authority=await issuer(randomBytes(32));
const base={holder:'123',age:18,income:249999,stateCode:12,student:1,employed:1,expiry:2000000000};
for(const [policy,changes,expected] of [
  [0,{age:17},0],[0,{},1],[1,{income:250000},0],[1,{},1],
  [2,{stateCode:11},0],[2,{},1],[3,{student:0},0],[3,{},1],
  [4,{employed:0},0],[4,{},1],[5,{},1],[5,{age:25},1],[5,{age:26},0],
  [5,{student:0},0],[5,{income:250000},0],[5,{stateCode:13},0]
]){
  const input={...authority.sign({...base,...changes}),challenge:randomId(),policy};
  const file={type:'mem'};
  await wtns.calculate(input,'out/credential_js/credential.wasm',file);
  const witness=await wtns.exportJson(file);
  assert.equal(Number(witness[1]),expected,JSON.stringify({policy,changes}));
}
console.log('All 16 policy examples passed');
