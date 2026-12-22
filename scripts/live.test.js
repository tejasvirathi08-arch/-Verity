import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200));});
  await page.goto('https://verity-credential-studio.vercel.app/');
  console.log(page.url(),await page.title());
  page.setDefaultTimeout(30000);
  page.on('response',r=>{if(r.url().includes('/api/'))console.log(new URL(r.url()).pathname,r.status());});
  const config=await page.evaluate(async()=> (await fetch('/api/config',{method:'POST'})).json());
  assert.equal(config.standalone,false);
  try {
    const click=selector=>page.click(selector);
    const tab=id=>click('[data-tab="'+id+'"]');
    await click('#signIn');await click('#demo');
    await tab('holder');
    await click('#sample');
    await page.waitForSelector('#cards .row');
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

    await click('#verify');
    await page.waitForSelector('#notice.error');
    assert.match(await page.innerText('#notice'),/already used/);
    console.log('Live wallet, credential, QR, proof, history and one-time collection verified');
  } catch(e){console.error(await page.innerText('#notice'));throw e;}
} finally {await browser.close();}
