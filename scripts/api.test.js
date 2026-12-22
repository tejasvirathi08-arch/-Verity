import { Wallet } from 'ethers';
import { groth16 } from 'snarkjs';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const [admin,holder,verifier]=Array.from({length:3},()=>Wallet.createRandom());
const dir=mkdtempSync(join(tmpdir(),'verity-test-'));
const origin='http://127.0.0.1:18976';
const child=spawn(process.execPath,['server.js'],{env:{...process.env,
  PORT:'18976',PUBLIC_ORIGIN:origin,ISSUER_WALLET:admin.address,VERITY_DATA:dir},stdio:['ignore','pipe','inherit']});
async function call(path,data={},token='') {
  const res=await fetch(origin+'/api/'+path,{method:'POST',headers:{origin,authorization:'Bearer '+token},body:JSON.stringify(data)});
  const reply=await res.json();
  if(!res.ok) throw Error(reply.error);
  return reply;
}
async function connect(w) {
  const {message}=await call('nonce',{address:w.address});
  const auth={message,signature:await w.signMessage(message)};
  const {token}=await call('login',auth);
  await assert.rejects(call('login',auth));
  return (path,data)=>call(path,data,token);
}
async function run(){
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server stopped')})]);
  const a=await connect(admin), h=await connect(holder), v=await connect(verifier);
  const sample={wallet:holder.address,age:25,stateCode:12,student:1,employed:0,income:249999,days:30};
  await assert.rejects(h('issue',sample));
  await assert.rejects(a('issue',{...sample,age:256}));
  const card=await a('issue',sample);
  const renewed=await a('renew',{...card,days:60});
  const {id}=await v('request',{policy:5});
  assert.match((await v('qr',{id})).url,/^data:image\/png/);
  await assert.rejects(h('input',{...card,id}));
  await assert.rejects(v('input',{...renewed,id}));
  const {requester,...input}=await h('input',{...renewed,id});
  assert.equal(requester,verifier.address);
  const prove=values=>groth16.fullProve(values,'out/credential_js/credential.wasm','out/credential.zkey');
  const result=await prove(input);
  assert.equal((await h('present',{id,...result})).eligible,true);
  await assert.rejects(h('verify',{id}));
  assert.equal((await v('verify',{id})).eligible,1);
  await assert.rejects(v('verify',{id}));
  assert.equal((await v('status')).history.length,1);
  const next=await v('request',{policy:4});
  const {requester:unused,...other}=await h('input',{...renewed,...next});
  assert.equal((await h('present',{...next,...await prove(other)})).eligible,false);
  await a('revoke',renewed);
  await assert.rejects(v('verify',next),/revoked/);
  console.log('Wallet login, roles, QR, renewal, eligibility, replay and revocation passed');
}
let status=0;
try { await run(); } catch(e){ console.error(e); status=1; }
finally {
  if(child.exitCode===null) {child.kill(); await once(child,'exit');}
  rmSync(dir,{recursive:true,force:true});
}
process.exit(status);
