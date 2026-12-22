import http from 'node:http';
import { readFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { getAddress } from 'ethers';
import { service } from './lib/service.js';
import { localDatabase } from './lib/sqlite.js';
const port = Number(process.env.PORT || 8765);
const origin = process.env.PUBLIC_ORIGIN || 'http://127.0.0.1:' + port;
const dir = process.env.VERITY_DATA || '.verity';
mkdirSync(dir, {recursive:true, mode:0o700});
function secret(name) {
  const file = dir + '/' + name;
  if (!existsSync(file)) writeFileSync(file, randomBytes(32), {flag:'wx',mode:0o600});
  return readFileSync(file);
}
const storage = secret('storage.key');
const admin = process.env.ISSUER_WALLET && getAddress(process.env.ISSUER_WALLET);
const code = admin ? null : randomBytes(12).toString('hex');
if (!admin && process.env.PUBLIC_ORIGIN) throw Error('Set ISSUER_WALLET before hosting');
const key = JSON.parse(readFileSync('out/verification_key.json'));
const db=localDatabase(dir);
const api=await service({db,origin,issuerKey:secret('issuer.key'),storage,admin,code,key});
function check(value,message="Invalid request"){ if(!value) throw Error(message); }
const files = {
  '/supabase.js':'node_modules/@supabase/supabase-js/dist/umd/supabase.js',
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
    if(req.url==='/api/config') return res.end(JSON.stringify({standalone:false}));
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
