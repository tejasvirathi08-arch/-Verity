import { readFileSync } from 'node:fs';
import postgres from 'postgres';

export function adapter(client) {
  return {
    async query(sql,...args) {
      let index=0;
      const text=sql.replace(/\?/g,()=>'$'+(++index));
      const rows=await client.unsafe(text,args);
      return rows.map(row=>row.expiry===undefined?row:{...row,expiry:Number(row.expiry)});
    },
    transaction:fn=>client.begin(tx=>fn(adapter(tx)))
  };
}

export function connect(url) {
  if(!url) throw Error('Missing POSTGRES_URL');
  const parsed=new URL(url);
  // Keep TLS enabled regardless of pooler URL query parameters.
  parsed.search='';
  const client=postgres(parsed.href,{
    ssl:{ca:readFileSync('lib/supabase-ca.crt','utf8'),rejectUnauthorized:true},prepare:false,max_pipeline:1,max:2,idle_timeout:15,connect_timeout:10
  });
  return adapter(client);
}
