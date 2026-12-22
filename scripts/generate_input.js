import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { issuer, randomId } from './issuer.js';

mkdirSync('out', {recursive:true});
const demo = await issuer(randomBytes(32));
const sample = demo.sign({age:21, income:35000, stateCode:12, student:1,
  employed:0, holder:'123', expiry:Math.floor(Date.now()/1000)+86400});
writeFileSync('out/input.json', JSON.stringify({...sample, challenge:randomId(), policy:5}));
