import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200));});
  await page.goto('https://verity-credential-studio.vercel.app/');
  console.log(page.url(),await page.title());
  await page.click('#tryProof',{timeout:15000});
  await page.waitForFunction(()=>document.querySelector('#offlineResult').textContent.includes('Verified')||document.querySelector('#offlineResult').textContent.includes('failed'),null,{timeout:70000});
  const result=await page.innerText('#offlineResult');
  console.log(result);
  assert.match(result,/Verified · Eligible/);
} finally {await browser.close();}
