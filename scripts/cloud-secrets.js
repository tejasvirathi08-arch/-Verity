import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const target=join(homedir(),'.verity-cloud.env');
const lines=['VERITY_ISSUER_KEY','VERITY_STORAGE_KEY'].map(name=>name+'='+randomBytes(32).toString('hex'));
writeFileSync(target,lines.join('\n')+'\n',{flag:'wx',mode:0o600});
console.log('Keys saved outside the project in',target);
console.log('Store them privately. Use the same keys for future deployments.');
