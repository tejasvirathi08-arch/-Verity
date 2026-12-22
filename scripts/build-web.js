import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('public',{recursive:true});
for(const file of ['app.js','index.html','style.css']) copyFileSync('frontend/'+file,'public/'+file);
for(const file of ['credential.wasm','credential.zkey','contract.json']) copyFileSync('release/'+file,'public/'+file);
copyFileSync('node_modules/ethers/dist/ethers.umd.min.js','public/ethers.js');
copyFileSync('node_modules/jsqr/dist/jsQR.js','public/qr.js');
copyFileSync('node_modules/snarkjs/build/snarkjs.min.js','public/snark.js');

copyFileSync('release/verification_key.json','public/verification_key.json');
copyFileSync('release/example.json','public/example.json');
copyFileSync('node_modules/@supabase/supabase-js/dist/umd/supabase.js','public/supabase.js');
