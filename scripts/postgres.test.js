import { PGlite } from '@electric-sql/pglite';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { service } from '../lib/service.js';
import { adapter } from '../lib/postgres.js';
import { Wallet } from 'ethers';
import { groth16 } from 'snarkjs';
import assert from 'node:assert/strict';

const [admin,holder,verifier]=Array.from({length:3},()=>Wallet.createRandom());
const pg=new PGlite();
const driver=client=>({
  unsafe:async(text,args)=>(await client.query(text,args)).rows,
  begin:fn=>client.transaction(tx=>fn(driver(tx)))
});
await pg.exec(readFileSync('supabase/migrations/202612220001_verity.sql','utf8'));
const runtime=readFileSync('supabase/migrations/202612220002_runtime.sql','utf8');
await pg.exec(runtime);
await pg.exec(runtime);
await pg.exec('SET ROLE verity_runtime');
assert.equal((await pg.query("SELECT has_table_privilege(current_user,'verity.cards','DELETE') AS allowed")).rows[0].allowed,false);
const config={db:adapter(driver(pg)),issuerKey:randomBytes(32),storage:randomBytes(32),
  origin:'https://demo.example',admin:admin.address,code:null,
  key:JSON.parse(readFileSync('release/verification_key.json'))};
const instances=[await service(config),await service(config)];
let index=0;
function call(path,data={},token='') {
  return instances[index++%2](path,data,token);
}
async function connect(w) {
  const {message}=await call('nonce',{address:w.address});
  const auth={message,signature:await w.signMessage(message)};
  const {token}=await call('login',auth);
  await assert.rejects(call('login',auth));
  return (path,data)=>call(path,data,token);
}
async function run(){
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
  const prove=values=>groth16.fullProve(values,'release/credential.wasm','release/credential.zkey');
  const result=await prove(input);
  assert.equal((await h('present',{id,...result})).eligible,true);
  await assert.rejects(h('verify',{id}));
  const results=await Promise.allSettled([v('verify',{id}),v('verify',{id})]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(results.find(x=>x.status==='fulfilled').value.eligible,1);
  await assert.rejects(v('verify',{id}));
  assert.equal((await v('status')).history.length,1);
  const next=await v('request',{policy:4});
  const {requester:unused,...other}=await h('input',{...renewed,...next});
  assert.equal((await h('present',{...next,...await prove(other)})).eligible,false);
  await a('revoke',renewed);
  await assert.rejects(v('verify',next),/revoked/);
  const sampleApi=await service({...config,admin:null,sampleMode:true});
  const {message}=await sampleApi('nonce',{address:verifier.address});
  const {token}=await sampleApi('login',{message,signature:await verifier.signMessage(message)});
  const sampleCard=await sampleApi('sample',{wallet:admin.address,age:99},token);
  assert.deepEqual(await sampleApi('sample',{},token),sampleCard);
  const request=await sampleApi('request',{policy:5},token);
  const sampleInput=await sampleApi('input',{...request,...sampleCard},token);
  assert.equal(sampleInput.age,21);
  assert.equal(sampleInput.holder,BigInt(verifier.address).toString());
  await assert.rejects(sampleApi('issue',sample,token));
  const account=Wallet.createRandom().address;
  const self=await sampleApi('status',{},undefined,account);
  assert.equal(self.issuer,false);
  assert.equal(self.cards.length,0);
  await assert.rejects(sampleApi('input',{...request,...sampleCard},undefined,account));
  await assert.rejects(instances[0]('issue',sample,undefined,admin.address));
  console.log('Sample wallet and account isolation passed');
  console.log('Wallet login, roles, QR, renewal, eligibility, replay and revocation passed');
}

let status=0;
try {await run(); console.log('Two service instances and concurrent collection passed');}
catch(e){console.error(e);status=1;}
finally {await pg.close();}
process.exit(status);
