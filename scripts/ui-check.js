import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try{
 const p=await browser.newPage({viewport:{width:1360,height:940},deviceScaleFactor:0.6});
 p.setDefaultTimeout(60000);
 const url='https://verity-credential-studio.vercel.app/';
 if(process.argv.includes('preview')) await p.route(url+'**',route=>{
  const f=new URL(route.request().url()).pathname.slice(1)||'index.html';
  return ['index.html','app.js','style.css'].includes(f)?route.fulfill({path:'frontend/'+f}):route.continue();
 });
 p.on('pageerror',e=>console.log(e.message));
 await p.goto(url);
 async function shot(name,width){
  await p.setViewportSize({width,height:940});
  await p.waitForTimeout(250);
  await p.screenshot({path:'out/'+name+'.jpg',fullPage:true});
  if(name==='home'||name==='phone'){
   const heading=p.getByRole('heading',{name:'Verity',exact:true});
   const box=await heading.boundingBox();
   const login=await p.locator('#signIn').boundingBox();
   assert(box && box.y>=0 && box.y+box.height<login.y);
   assert(Math.abs(box.x+box.width/2-width/2)<1);
   assert.deepEqual(await p.locator('button:visible').allTextContents(),['Log in','Create account']);
   await p.mouse.wheel(0,800);
   await p.waitForTimeout(100);
   assert(await p.evaluate(()=>scrollY===0&&document.documentElement.scrollHeight===innerHeight));
  }
 }
 await shot('home',1360);await shot('phone',390);
 if(!process.argv.includes('before')){
  await p.click('#signIn');await p.click('#demo');await p.waitForSelector('#runDemo');
  await shot('start',390);
  await p.click('#runDemo');
  await p.waitForSelector('#seeHistory',{timeout:90000});
  console.log(await p.innerText('#demoResult'));
  assert.match(await p.innerText('#demoResult'),/Eligible/);
  await shot('result',1360);
  await p.click('#theme');await p.click('#lang');
  for(const id of ['holder','verifier','guide']){
   await p.click('[data-tab="'+id+'"]');
   await shot(id,360);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
 }
} finally {await browser.close()}
