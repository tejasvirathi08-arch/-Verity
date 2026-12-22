import http from 'node:http';
import { readFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { getAddress, verifyMessage } from 'ethers';
import QRCode from 'qrcode';
import { groth16 } from 'snarkjs';
import { issuer, randomId } from './scripts/issuer.js';

const port = Number(process.env.PORT || 8765);
const origin = process.env.PUBLIC_ORIGIN || 'http://127.0.0.1:' + port;
const dir = process.env.VERITY_DATA || '.verity';
mkdirSync(dir, {recursive:true, mode:0o700});
function secret(name) {
  const file = dir + '/' + name;
  if (!existsSync(file)) writeFileSync(file, randomBytes(32), {flag:'wx',mode:0o600});
  return readFileSync(file);
}
const authority = await issuer(secret('issuer.key'));
const storage = secret('storage.key');
const admin = process.env.ISSUER_WALLET && getAddress(process.env.ISSUER_WALLET);
const code = admin ? null : randomBytes(12).toString('hex');
if (!admin && process.env.PUBLIC_ORIGIN) throw Error('Set ISSUER_WALLET before hosting');
const key = JSON.parse(readFileSync('out/verification_key.json'));
const db = new DatabaseSync(dir + '/records.db');
db.exec(`CREATE TABLE IF NOT EXISTS cards(serial TEXT PRIMARY KEY, wallet TEXT, expiry INTEGER, revoked INTEGER, payload TEXT);
CREATE TABLE IF NOT EXISTS events(wallet TEXT, policy INTEGER, eligible INTEGER, stamp INTEGER);`);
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
const login = new Map(), sessions = new Map(), requests = new Map();
setInterval(()=>{
  for (const map of [login,sessions,requests])
    for (const [id,item] of map) if (item.until <= now()) map.delete(id);
},60000).unref();
function check(ok,msg='Invalid request') { if(!ok) throw new Error(msg); }
function integer(n,max,min=0) {
  check(Number.isInteger(n) && n>=min && n<=max,'Check numeric fields');
  return n;
}
const rowFor = id => db.prepare('SELECT * FROM cards WHERE serial=?').get(id);
function active(row) {
  check(row && !row.revoked && row.expiry>now(),'Credential missing, revoked or expired');
}
function challenge(id) {
  const q = requests.get(id);
  check(q && q.until>now(),'Request expired or already used');
  return q;
}
async function api(path,b,token) {
  if(path==='nonce') {
    const address = getAddress(b.address);
    const message = [origin,'Sign in to Verity',address,'Nonce '+randomId(),'Expires '+(now()+120)].join('\n');
    login.set(message,{address,until:now()+120});
    return {message};
  }
  if(path==='login') {
    const item = login.get(b.message);
    login.delete(b.message);
    check(item && item.until>now() && verifyMessage(b.message,b.signature)===item.address,'Sign in again');
    const id = randomId();
    sessions.set(id,{address:item.address,issuer:item.address===admin,until:now()+3600});
    return {token:id};
  }
  const user = sessions.get(token);
  check(user && user.until>now(),'Connect your wallet to continue');
  const wallet = user.address;
  if(path==='logout') { sessions.delete(token); return {}; }
  if(path==='unlock') {
    check(code && b.code===code,'Invalid local issuer code');
    user.issuer=true;
    return {};
  }
  if(path==='status') {
    const cards=db.prepare('SELECT serial,wallet,expiry,revoked FROM cards WHERE wallet=? OR ? ORDER BY rowid DESC').all(wallet,+user.issuer);
    const history=db.prepare('SELECT policy,eligible,stamp FROM events WHERE wallet=? ORDER BY rowid DESC LIMIT 10').all(wallet);
    return {wallet,issuer:user.issuer,local:!!code,cards,history};
  }
  if(['issue','renew','revoke'].includes(path)) {
    check(user.issuer,'Issuer access required');
    const old=path==='issue'?null:rowFor(b.serial);
    if(path!=='issue') check(old && !old.revoked,'Unknown or revoked credential');
    if(path==='revoke') {
      db.prepare('UPDATE cards SET revoked=1 WHERE serial=?').run(old.serial);
      return {};
    }
    const address=old?old.wallet:getAddress(b.wallet);
    const c=old?open(old):b;
    const expiry=now()+86400*integer(b.days,365,1);
    const signed=authority.sign({age:integer(c.age,125),income:integer(c.income,4294967295),
      stateCode:integer(c.stateCode,255),student:integer(c.student,1),employed:integer(c.employed,1),
      holder:BigInt(address).toString(),expiry});
    db.exec('BEGIN');
    try {
      if(old) db.prepare('UPDATE cards SET revoked=1 WHERE serial=?').run(old.serial);
      db.prepare('INSERT INTO cards VALUES (?,?,?,0,?)').run(signed.serial,address,expiry,seal(signed));
      db.exec('COMMIT');
    } catch(e) { db.exec('ROLLBACK'); throw e; }
    return {serial:signed.serial};
  }
  if(path==='request') {
    const id=randomId();
    requests.set(id,{wallet,policy:integer(b.policy,5),until:now()+600});
    return {id};
  }
  const q=challenge(b.id);
  if(path==='qr') {
    check(q.wallet===wallet || q.holder===wallet);
    return {url:await QRCode.toDataURL(b.id,{width:220})};
  }
  if(path==='input') {
    const row=rowFor(b.serial);
    active(row);
    check(row.wallet===wallet && !q.proof,'Choose your own active credential and an open request');
    return {...open(row),challenge:b.id,policy:q.policy,requester:q.wallet};
  }
  if(path==='present') {
    const s=b.publicSignals;
    check(Array.isArray(s) && s.length===9 && s.every(v=>typeof v==='string' && /^(0|[1-9][0-9]{0,76})$/.test(v)));
    const [result,,x,y,holder,serial,expiry,id,policy]=s;
    const row=rowFor(serial);
    active(row);
    check(!q.proof && row.wallet===wallet && holder===String(BigInt(wallet)) &&
      x===authority.pub.issuerPubKeyX && y===authority.pub.issuerPubKeyY &&
      expiry===String(row.expiry) && id===b.id && policy===String(q.policy) && ['0','1'].includes(result),'Credential or request mismatch');
    check(b.proof?.protocol==='groth16' && b.proof.curve==='bn128','Expected a BN254 Groth16 proof');
    check(await groth16.verify(key,s,b.proof),'Invalid proof');
    check(challenge(id)===q && !q.proof);
    active(rowFor(serial));
    Object.assign(q,{holder:wallet,proof:b.proof,signals:s});
    return {eligible:result==='1'};
  }
  if(path==='verify') {
    check(q.wallet===wallet,'Only the requesting verifier can collect this proof');
    check(q.proof,'Waiting for the holder to present a proof');
    active(rowFor(q.signals[5]));
    const eligible=Number(q.signals[0]);
    db.prepare('INSERT INTO events VALUES (?,?,?,?)').run(wallet,q.policy,eligible,now());
    requests.delete(b.id);
    return {eligible,policy:q.policy,proof:q.proof,signals:q.signals};
  }
  throw Error('Unknown action');
}

const files = {
  '/':'frontend/index.html','/style.css':'frontend/style.css','/app.js':'frontend/app.js',
  '/ethers.js':'node_modules/ethers/dist/ethers.umd.min.js','/qr.js':'node_modules/jsqr/dist/jsQR.js',
  '/snark.js':'node_modules/snarkjs/build/snarkjs.min.js','/credential.wasm':'out/credential_js/credential.wasm',
  '/credential.zkey':'out/credential.zkey','/contract.json':'artifacts/contracts/Verifier.sol/Groth16Verifier.json'
};
const types={js:'text/javascript',html:'text/html',css:'text/css',json:'application/json',wasm:'application/wasm'};
http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' data:; frame-ancestors 'none'");
  if(req.url==='/favicon.ico') return res.writeHead(204).end();
  const file=Object.hasOwn(files,req.url) && files[req.url];
  if(req.method==='GET' && file) {
    if(!existsSync(file)) return res.writeHead(404).end();
    res.setHeader('Content-Type',(types[file.split('.').pop()]||'application/octet-stream')+(file.endsWith('.html')?'; charset=utf-8':''));
    return res.end(readFileSync(file));
  }
  res.setHeader('Content-Type','application/json');
  try {
    check(req.method==='POST' && req.headers.origin===origin && req.url.startsWith('/api/'),'Invalid origin or route');
    let data='';
    for await (const chunk of req) { data+=chunk; check(data.length<16000); }
    const result=await api(req.url.slice(5),JSON.parse(data),req.headers.authorization?.slice(7));
    res.end(JSON.stringify(result));
  } catch(e) {
    res.statusCode=400;
    res.end(JSON.stringify({error:e.message.slice(0,140)}));
  }
}).listen(port,'127.0.0.1',()=>{
  console.log('Verity',origin);
  if(code) console.log('Local issuer access code',code);
});
