import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const dir=mkdtempSync(join(tmpdir(),'verity-ui-'));
const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'18978',
  VERITY_DATA:dir,ISSUER_WALLET:'',PUBLIC_ORIGIN:''},stdio:['ignore','pipe','inherit']});
let browser,page;
try {
  const code=await new Promise((resolve,reject)=>{
    child.stdout.on('data',buf=>{
      const match=buf.toString().match(/access code ([a-f0-9]+)/);
      if(match) resolve(match[1]);
    });
    child.once('exit',()=>reject(Error('Server stopped')));
  });
  browser=await chromium.launch({channel:'chrome',headless:true});
  page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  page.on('console',m=>{if(m.type()==='error') console.log(m.text().slice(0,220));});
  page.setDefaultTimeout(8000);
  await page.goto('http://127.0.0.1:18978');
  const click=selector=>page.click(selector);
  const tab=id=>click('[data-tab="'+id+'"]');
  await click('#signIn');await click('#demo');
  await tab('issuer');
  await page.fill('#code',code);
  await click('#unlock');
  await click('#mine');
  await click('#issue button:not([type])');
  await page.waitForSelector('#registry .row');
  await tab('verifier');
  await click('#request');
  await page.waitForSelector('#invite code');
  const image=await page.getAttribute('#invite img','src');
  await tab('holder');
  await page.fill('#requestId','');
  await page.setInputFiles('[data-target=requestId]',{name:'code.png',mimeType:'image/png',
    buffer:Buffer.from(image.split(',')[1],'base64')});
  await click('#review');
  await click('#present');
  await page.waitForSelector('#shared code,#notice.error',{timeout:90000});
  assert.match(await page.innerText('#notice'),/Proof submitted/);
  await tab('verifier');
  await click('#verify');
  await page.waitForSelector('#history .row');
  assert.match(await page.innerText('#result'),/Eligible/);
  await page.setViewportSize({width:375,height:800});
  await click('#lang');
  await click('#theme');
  for(const id of ['holder','issuer','verifier']){
    await tab(id);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  console.log('Chrome passed · issuance, QR scan, proof, verification, mobile layout');
} catch(e){
  if(page) console.log(await page.innerText('#notice'));
  throw e;
} finally {
  await browser?.close();
  if(child.exitCode===null){child.kill();await once(child,'exit');}
  rmSync(dir,{recursive:true,force:true});
}
