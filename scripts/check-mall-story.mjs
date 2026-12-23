/* global window, __storyCheck, __presenceCheck */
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createMallLiveService} from '../shared/mall-live-server.mjs';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

// Real presence client, public feed projection and viewer in separate browser
// contexts. Every telemetry write is intercepted in memory; no test visitors
// or notifications are sent to the production backend.
const profile=process.env.MALL_STORY_PROFILE||'desktop',mobile=profile!=='desktop';
const origin=process.env.MALL_STORY_ORIGIN||'http://127.0.0.1:5177';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname),'Local development only');
const out='output/mall-story-implementation/'+profile;await mkdir(out,{recursive:true});
const report={profile,localOnly:true,errors:[],samples:[],presenceRequests:0};
// Test data must not hide a disconnected development server. Check the real
// source before installing any browser fixtures; empty but live is valid.
const actualSource=await fetch(origin+'/api/mall/live',{signal:AbortSignal.timeout(10000)}).then(r=>r.json());
report.liveSource={state:actualSource.state,observedAt:actualSource.observedAt};
assert.equal(actualSource.state,'live','The local real visitor feed is unavailable; fix its connection before checking a simulated camera story');
const visitors=new Map();let stores=[];
const service=createMallLiveService({visits:true,readScene:async()=>({server_time:new Date().toISOString(),stores,visitors:[...visitors.values()],events:[]})});
const hook=`
const storyResets=[];
const resetStory=film.reset.bind(film);film.reset=(...args)=>{storyResets.push({time,kind:'reset'});return resetStory(...args);};
const resizeStory=film.resize.bind(film);film.resize=(...args)=>{storyResets.push({time,kind:'resize'});return resizeStory(...args);};
window.__storyCheck={
 read(){return{time,state:window.__atrium.state,story:window.__atrium.story,resets:storyResets,
  actors:simulation.people.filter(a=>!a.builder).map(a=>({id:a.id,phase:a.phase,store:a.intent.storeId,product:a.intent.product,
   focus:a.focusProduct?.product.id,inside:a.inside,x:a.x,z:a.z,moving:a.moving,
   assessment:storyAssessment(stage,stage.shot,a,stage.diagnostics.cinema?.age||0)}))};},
 catalog(){return layout.shops.filter(s=>s.status==='open').map(s=>({id:s.id,name:s.name,status:s.status,
  distance:Math.hypot(s.x-layout.entrance.x,s.z-layout.entrance.z),products:s.gallery.map(f=>({id:f.product.id,name:f.product.name}))}));},
 capture(){return new Promise(resolve=>requestAnimationFrame(()=>{stage.render(null,0);resolve(stage.renderer.domElement.toDataURL('image/png'));}));}
};`;
const browser=await (profile==='webkit'?webkit.launch():chromium.launch({channel:'chrome',headless:true}));
let page,frame,phone,latest;
async function sample(){
 latest=await frame.evaluate(()=>__storyCheck.read());
 report.samples.push({at:Date.now(),...latest});return latest;
}
async function until(check,timeout,label){
 const began=Date.now();let sequence=-1;
 while(Date.now()-began<timeout){
  const s=await sample();
  if(s.story.cuts!==sequence){sequence=s.story.cuts;console.log(JSON.stringify({step:label,time:Math.round(s.time*10)/10,mode:s.story.mode,cut:s.story.history.at(-1),fps:s.state.fps}));}
  if(check(s))return s;await page.waitForTimeout(500);
 }
 throw Error('Timed out: '+label);
}
async function capture(name){const url=await frame.evaluate(()=>__storyCheck.capture());await writeFile(out+'/'+name+'.png',Buffer.from(url.split(',')[1],'base64'));}
try{
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:1000},deviceScaleFactor:mobile?3:1,
  ...(mobile?{isMobile:true,hasTouch:true}:{}),reducedMotion:'no-preference'});
 await blockPreviewTelemetry(context);
 await context.route('**/api/mall/live',async route=>route.fulfill({json:await service.get(),headers:{'Cache-Control':'private, no-store'}}));
 await context.route('**/kaubamaja3d/atrium/mall.js',async route=>route.fulfill({contentType:'text/javascript',body:await readFile('public/kaubamaja3d/atrium/mall.js','utf8')+hook}));
 page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
 await page.goto(origin+'/?preview=kaubamaja&theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
 frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));assert.ok(frame);
 stores=await frame.evaluate(()=>__storyCheck.catalog());
 const shop=stores.filter(s=>s.products.length>=2).sort((a,b)=>a.distance-b.distance)[0];assert.ok(shop);
 report.shop=shop.name;
 await page.waitForTimeout(10000);await sample();
 const phoneContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await phoneContext.route('**/functions/v1/**',async route=>{
  if(new URL(route.request().url()).pathname.endsWith('/mall-presence')){
   const data=route.request().postDataJSON();report.presenceRequests++;
   const prior=visitors.get(data.session_id),now=new Date().toISOString();
   if(!prior||data.view_started>=prior.view_started){
    const changed=!prior||prior.store_id!==data.store_id||prior.product_id!==data.product_id;
    visitors.set(data.session_id,{id:data.session_id,active:!data.leaving,store_id:data.store_id,product_id:data.product_id,
     view_started:data.view_started,entered_at:prior?.entered_at||now,activity_at:changed?now:prior.activity_at,
     seen_at:now,reading_active:data.reading_active,device_type:'mobile'});
   }
  }
  await route.fulfill({status:202,json:{accepted:true}});
 });
 await phoneContext.route('**/__story-visitor',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width"><script type="module">
 import {startMallPresence} from '/src/lib/mallJourney.ts';
 let presence=startMallPresence();
 window.__presenceCheck={visit(store,product){presence.stop();presence=startMallPresence(store);presence.activity(product);},stop(){presence.stop();}};
 </script>`}));
 phone=await phoneContext.newPage();phone.on('pageerror',e=>report.errors.push(e.message));
 const joined=Date.now();await phone.goto(origin+'/__story-visitor');
 await phone.waitForFunction(()=>window.__presenceCheck);
 const arrival=await until(s=>s.story.history.some(c=>c.beat==='arrival'),15000,'arrival cut');
 report.arrivalCutMs=Date.now()-joined;
 const visible=await until(s=>s.actors.some(a=>a.assessment.safe),18000,'visible arrival');
 report.visibleArrivalMs=Date.now()-joined;const actor=visible.actors[0].id;
 assert.match(actor,/^web-visit:/);assert.equal(arrival.story.history.find(c=>c.beat==='arrival').subjectId,actor);
 await capture('arrival');
 // The phone changes to a real published product using the same anonymous
 // journey. The desktop must keep one actor instead of spawning a substitute.
 const product=shop.products[0].id,changed=Date.now();
 await phone.evaluate(({store,product})=>__presenceCheck.visit(store,product),{store:shop.id,product});
 await until(s=>s.actors.some(a=>a.id===actor&&a.product===product),10000,'product event');
 report.productEventMs=Date.now()-changed;
 await until(s=>s.actors.some(a=>a.id===actor&&a.phase==='in_store'&&a.focus===product),100000,'walk to product');
 const productCut=await until(s=>s.story.history.some(c=>c.subjectId===actor&&c.beat==='detail'),60000,'product detail');
 report.productDetailMs=Date.now()-changed;await capture('product');
 assert.equal(productCut.actors.filter(a=>a.id===actor).length,1);
 const episode=productCut.story.episode,subject=productCut.story.subjectId;
 await page.setViewportSize(mobile?{width:414,height:896}:{width:1400,height:950});
 const resized=await sample();assert.equal(resized.story.subjectId,subject);assert.equal(resized.story.episode,episode);
 await until(s=>s.story.history.some(c=>c.subjectId===actor&&c.beat==='reaction'),45000,'reaction after resize');
 await capture('reaction');
 const release=await until(s=>{
  const detail=s.story.history.find(c=>c.subjectId===actor&&c.beat==='detail');
  return s.story.history.some(c=>c.time>detail?.time&&c.beat==='release'&&c.exterior);
 },45000,'exterior release');
 assert.ok(release.actors.some(a=>a.id===actor),'Exterior shots return while the visitor is still present');
 await capture('release');
 // Use the real host controls; the host owns playback and would overwrite an
 // artificial pause sent only to its iframe at the next activity poll.
 await page.locator('.directory-mall').focus();await page.keyboard.press('Space');
 await page.locator('.directory-mall[data-paused=true]').waitFor();
 await page.waitForTimeout(600);const stopped=await sample();await page.waitForTimeout(1500);const held=await sample();
 assert.equal(held.time,stopped.time);assert.equal(held.state.cinema?.age,stopped.state.cinema?.age);
 await page.keyboard.press('Space');await page.waitForTimeout(2000);await sample();
 assert.deepEqual(report.errors,[]);assert.ok(report.presenceRequests>=3);
 assert.equal(latest.resets.filter(r=>r.kind==='reset').length,0,'Catalogue polling cannot restart the story');
 for(const s of report.samples)assert.ok(s.state.quality.cache.bytes<=s.state.quality.cache.budget);
 if(mobile){assert.equal(latest.state.quality.kind,'phone');assert.equal(latest.state.quality.proxyLimit,2);}
 report.history=latest.story.history;report.passed=true;
 console.log(JSON.stringify({passed:true,profile,arrivalCutMs:report.arrivalCutMs,visibleArrivalMs:report.visibleArrivalMs,
  productEventMs:report.productEventMs,productDetailMs:report.productDetailMs,requests:report.presenceRequests}));
}catch(error){report.failure=error.message;throw error;}
finally{
 if(frame){report.lastState=await sample().catch(()=>latest);await capture('last').catch(()=>{});}
 if(phone)await phone.evaluate(()=>__presenceCheck.stop()).catch(()=>{});
 await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();
}
