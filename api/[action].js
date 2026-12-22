import {authUrl,accountFor} from '../lib/accounts.js';
import { readFileSync } from 'node:fs';
import { getAddress } from 'ethers';
import { service, RequestError } from '../lib/service.js';
import { connect } from '../lib/postgres.js';

for(const name of ['VERITY_ISSUER_KEY','VERITY_STORAGE_KEY','VERITY_SAMPLE_MODE','POSTGRES_URL','PUBLIC_ORIGIN']) {
  if(process.env[name]) process.env[name]=process.env[name].trim();
}
let ready;
function initialize() {
  const {PUBLIC_ORIGIN,POSTGRES_URL,ISSUER_WALLET,VERITY_ISSUER_KEY,VERITY_STORAGE_KEY}=process.env;
  const sampleMode=process.env.VERITY_SAMPLE_MODE==='true' && !ISSUER_WALLET;
  if(!PUBLIC_ORIGIN?.startsWith('https://') || new URL(PUBLIC_ORIGIN).origin!==PUBLIC_ORIGIN ||
    (!ISSUER_WALLET && !sampleMode) || VERITY_STORAGE_KEY===VERITY_ISSUER_KEY ||
    ![VERITY_ISSUER_KEY,VERITY_STORAGE_KEY].every(x=>/^[a-f0-9]{64}$/.test(x||''))) {
    throw Error('Missing or invalid server configuration');
  }
  return service({db:connect(POSTGRES_URL),origin:PUBLIC_ORIGIN,
    issuerKey:Buffer.from(VERITY_ISSUER_KEY,'hex'),storage:Buffer.from(VERITY_STORAGE_KEY,'hex'),
    sampleMode,admin:sampleMode?null:getAddress(ISSUER_WALLET),code:null,
    key:JSON.parse(readFileSync('release/verification_key.json','utf8'))});
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json');
  const reject=(status,error)=>{res.statusCode=status;res.end(JSON.stringify({error}));};
  const key=process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if(req.url.split('?')[0]==='/api/config') {
    return res.end(JSON.stringify({standalone:!process.env.POSTGRES_URL,authUrl,publishableKey:key?.startsWith("sb_publishable_")?key:undefined}));
  }
  if(req.method!=='POST'||!req.headers.origin||req.headers.origin!==process.env.PUBLIC_ORIGIN)
    return reject(403,'Check deployment origin');
  try {
    const action=new URL(req.url,'https://localhost').pathname.split('/').pop();
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(!body||Array.isArray(body)||typeof body!=='object'||JSON.stringify(body).length>16000)
      return reject(400,'Invalid request body');
    ready??=initialize();
    const api=await ready;
    const token=req.headers.authorization?.match(/^Bearer ([0-9]+)$/)?.[1];
    const jwt=req.headers.authorization?.match(/^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/)?.[1];
    const account=jwt && await accountFor(jwt,key,Buffer.from(process.env.VERITY_STORAGE_KEY,'hex'));
    if(jwt && !account) return reject(401,'Sign in again to continue.');
    res.end(JSON.stringify(await api(action,body,token,account)));
  } catch(e) {
    if(e instanceof RequestError) return reject(400,e.message);
    if(e instanceof SyntaxError||e.code==='INVALID_ARGUMENT') return reject(400,'Invalid input');
    console.error('Verity API failed',e.code||e.name);
    return reject(503,'Check server configuration and database access');
  }
}
