import { randomBytes,createHash,createCipheriv,createDecipheriv } from 'node:crypto';
import { getAddress, verifyMessage } from 'ethers';
import QRCode from 'qrcode';
import { groth16 } from 'snarkjs';
import { issuer, randomId } from '../scripts/issuer.js';

export class RequestError extends Error {}
export async function service({db,origin,issuerKey,storage,admin,code,key,sampleMode=false}) {
  const authority=await issuer(issuerKey);
  function seal(card) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm',storage,iv);
    const body = Buffer.concat([cipher.update(JSON.stringify(card)),cipher.final()]);
    return Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64');
  }
  function open(row) {
    const data = Buffer.from(row.payload,'base64');
    const cipher = createDecipheriv('aes-256-gcm',storage,data.subarray(0,12));
    cipher.setAuthTag(data.subarray(12,28));
    return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString());
  }
  const now = () => Math.floor(Date.now()/1000);
  const digest=id=>createHash('sha256').update(id).digest('hex');
  async function put(kind,id,value) {
    await db.query('INSERT INTO verity.pending VALUES (?,?,?,?)',kind,digest(id),value.until,JSON.stringify(value));
  }
  async function lookup(kind,id,consume=false,sql=db) {
    if(!id || typeof id!=='string') return;
    const query=consume?'DELETE FROM verity.pending':'SELECT data FROM verity.pending';
    const [row]=await sql.query(query+' WHERE kind=? AND id=? AND expires>?'+(consume?' RETURNING data':''),kind,digest(id),now());
    return row && JSON.parse(row.data);
  }
  function check(ok,msg='Invalid request') { if(!ok) throw new RequestError(msg); }
  function integer(n,max,min=0) {
    check(Number.isInteger(n) && n>=min && n<=max,'Check numeric fields');
    return n;
  }
  const rowFor = async (id,sql=db) => (await sql.query('SELECT * FROM verity.cards WHERE serial=?',id))[0];
  function active(row) {
    check(row && !row.revoked && row.expiry>now(),'Credential missing, revoked or expired');
  }
  async function challenge(id) {
    const q = await lookup('request',id);
    check(q && q.until>now(),'Request expired or already used');
    return q;
  }
  async function api(path,b,token,account) {
    if(path==='nonce') {
      const address = getAddress(b.address);
      const message = [origin,'Sign in to Verity',address,'Nonce '+randomId(),'Expires '+(now()+120)].join('\n');
      await db.query('DELETE FROM verity.pending WHERE expires<=?',now());
      await put('login',message,{address,until:now()+120});
      return {message};
    }
    if(path==='login') {
      const item = await lookup('login',b.message,true);
      check(item && item.until>now() && verifyMessage(b.message,b.signature)===item.address,'Sign in again');
      const id = randomId();
      await put('session',id,{address:item.address,issuer:item.address===admin,until:now()+3600});
      return {token:id};
    }
    const user = account ? {address:account,until:now()+60} : await lookup('session',token);
    check(user && user.until>now(),'Connect your wallet to continue');
    const wallet = user.address;
    user.issuer=!account && (code?user.issuer:user.address===admin);
    if(path==='logout') { await lookup('session',token,true); return {}; }
    if(path==='unlock') {
      check(!account && code && b.code===code,'Invalid local issuer code');
      user.issuer=true;
      await db.query('UPDATE verity.pending SET data=? WHERE kind=? AND id=?',JSON.stringify(user),'session',digest(token));
      return {};
    }
    if(path==='status') {
      const cards=await db.query('SELECT serial,wallet,expiry,revoked FROM verity.cards WHERE wallet=? OR 1=? ORDER BY expiry DESC',wallet,+user.issuer);
      const history=await db.query('SELECT policy,eligible,stamp FROM verity.events WHERE wallet=? ORDER BY stamp DESC LIMIT 10',wallet);
      return {wallet,issuer:user.issuer,local:!!code,sampleMode,cards,history};
    }
    const sample=sampleMode && path==='sample';
    if(sample) {
      path='issue';
      b={wallet,age:21,income:35000,stateCode:12,student:1,employed:0,days:1};
      const [current]=await db.query('SELECT serial FROM verity.cards WHERE wallet=? AND expiry>? AND revoked=0 LIMIT 1',wallet,now());
      if(current) return current;
    }
    if(['issue','renew','revoke'].includes(path)) {
      check(sample||user.issuer,'Issuer access required');
      const old=path==='issue'?null:await rowFor(b.serial);
      if(path!=='issue') check(old && !old.revoked,'Unknown or revoked credential');
      if(path==='revoke') {
        await db.query('UPDATE verity.cards SET revoked=1 WHERE serial=?',old.serial);
        return {};
      }
      const address=old?old.wallet:getAddress(b.wallet);
      const c=old?open(old):b;
      const expiry=now()+86400*integer(b.days,365,1);
      const signed=authority.sign({age:integer(c.age,125),income:integer(c.income,4294967295),
        stateCode:integer(c.stateCode,255),student:integer(c.student,1),employed:integer(c.employed,1),
        holder:BigInt(address).toString(),expiry});
      await db.transaction(async tx=>{
        if(old) check((await tx.query('UPDATE verity.cards SET revoked=1 WHERE serial=? AND revoked=0 RETURNING serial',old.serial)).length,'Already revoked');
        await tx.query('INSERT INTO verity.cards VALUES (?,?,?,0,?)',signed.serial,address,expiry,seal(signed));
      });
      return {serial:signed.serial};
    }
    if(path==='request') {
      const id=randomId();
      await put('request',id,{wallet,policy:integer(b.policy,5),until:now()+600});
      return {id};
    }
    const q=await challenge(b.id);
    if(path==='qr') {
      check(q.wallet===wallet || q.holder===wallet);
      return {url:await QRCode.toDataURL(b.id,{width:220})};
    }
    if(path==='input') {
      const row=await rowFor(b.serial);
      active(row);
      check(row.wallet===wallet && !q.proof,'Choose your own active credential and an open request');
      return {...open(row),challenge:b.id,policy:q.policy,requester:q.wallet};
    }
    if(path==='present') {
      const s=b.publicSignals;
      check(Array.isArray(s) && s.length===9 && s.every(v=>typeof v==='string' && /^(0|[1-9][0-9]{0,76})$/.test(v)));
      const [result,,x,y,holder,serial,expiry,id,policy]=s;
      const row=await rowFor(serial);
      active(row);
      check(!q.proof && row.wallet===wallet && holder===String(BigInt(wallet)) &&
        x===authority.pub.issuerPubKeyX && y===authority.pub.issuerPubKeyY &&
        expiry===String(row.expiry) && id===b.id && policy===String(q.policy) && ['0','1'].includes(result),'Credential or request mismatch');
      check(b.proof?.protocol==='groth16' && b.proof.curve==='bn128','Expected a BN254 Groth16 proof');
      check(await groth16.verify(key,s,b.proof),'Invalid proof');
      active(await rowFor(serial));
      const updated={...q,holder:wallet,proof:b.proof,signals:s};
      const rows=await db.query('UPDATE verity.pending SET data=? WHERE kind=? AND id=? AND expires>? AND data=? RETURNING id',
        JSON.stringify(updated),'request',digest(id),now(),JSON.stringify(q));
      check(rows.length,'Request already filled or expired');
      return {eligible:result==='1'};
    }
    if(path==='verify') {
      check(q.wallet===wallet,'Only the requesting verifier can collect this proof');
      check(q.proof,'Waiting for the holder to present a proof');
      const eligible=Number(q.signals[0]);
      await db.transaction(async tx=>{
        check(await lookup('request',b.id,true,tx),'Request already consumed');
        active(await rowFor(q.signals[5],tx));
        await tx.query('INSERT INTO verity.events VALUES (?,?,?,?)',wallet,q.policy,eligible,now());
      });
      return {eligible,policy:q.policy,proof:q.proof,signals:q.signals};
    }
    throw Error('Unknown action');
  }

  return api;
}
