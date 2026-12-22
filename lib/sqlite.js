import { DatabaseSync } from 'node:sqlite';

export function localDatabase(dir) {
  const db=new DatabaseSync(dir+'/records.db');
  db.exec(`CREATE TABLE IF NOT EXISTS cards(serial TEXT PRIMARY KEY, wallet TEXT, expiry INTEGER, revoked INTEGER, payload TEXT);
  CREATE TABLE IF NOT EXISTS events(wallet TEXT, policy INTEGER, eligible INTEGER, stamp INTEGER);
  CREATE TABLE IF NOT EXISTS pending(kind TEXT,id TEXT,expires INTEGER,data TEXT,PRIMARY KEY(kind,id));`);
  const raw={query:(sql,...args)=>db.prepare(sql.replaceAll('verity.','')).all(...args)};
  let queue=Promise.resolve();
  function serialize(fn) {
    const result=queue.then(fn);
    queue=result.catch(()=>{});
    return result;
  }
  return {
    query:(...args)=>serialize(()=>raw.query(...args)),
    transaction:fn=>serialize(async()=>{
      db.exec('BEGIN IMMEDIATE');
      try {
        const result=await fn(raw);
        db.exec('COMMIT');
        return result;
      } catch(e){ db.exec('ROLLBACK');throw e; }
    })
  };
}
