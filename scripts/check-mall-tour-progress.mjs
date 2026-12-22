/* global __tourReview, __atrium */
import assert from 'node:assert/strict';
import {chromium,webkit,devices} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const profile=process.env.TOUR_PROFILE||'desktop',out=process.env.TOUR_OUTPUT||`output/mall-tour-progress-20261216/${profile}`;
const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname)&&!new URL(origin).hostname.endsWith('.localhost'))throw Error('Use a local development server');
await mkdir(out,{recursive:true});
const report={profile,localOnly:true,errors:[]};let crowd=0;
const hook=`
window.__tourReview={recording:false,cuts:[],losses:[],samples:[],lastSample:0,lastPlan:null,wasReady:false,
 start(){manual=false;paused=false;scenery.reset(stage,{forgetSequence:true});stage.cancelPreload();this.cuts=[];this.losses=[];this.samples=[];
  this.lastPlan=null;this.wasReady=false;this.started=time;this.recording=true;directCamera(true);
  return sceneryShots(layout,stage.aspect).map(s=>({id:s.id,duration:s.duration}));},
 sample(){if(!this.recording)return;const s=stage.shot,d=stage.diagnostics,plan=scenery.plan;
  if(plan){const ready=stage.hasShot(plan);if(this.lastPlan===plan.id&&this.wasReady&&!ready)this.losses.push({time,id:plan.id});
   this.lastPlan=plan.id;this.wasReady=ready;}else{this.lastPlan=null;this.wasReady=false;}
  if(this.cuts.at(-1)?.id!==s.id)this.cuts.push({time,id:s.id,source:s.cinema?.sourceId||s.sourceId||s.id,bridge:!!s.bridge,cinema:!!s.cinema,cursor:scenery.cursor});
  if(time-this.lastSample>=1){this.lastSample=time;this.samples.push({time,fps,shot:s.id,cursor:scenery.cursor,quality:d.quality.level,
   bytes:d.quality.cache.bytes,budget:d.quality.cache.budget,evictions:d.quality.cache.evictions,preparation:stage.__tourPreparation()});}},
 read(){return{time,cameraMode,elapsed:time-this.started,cursor:scenery.cursor,cuts:this.cuts,losses:this.losses,samples:this.samples,
  state:__atrium.state,preparation:stage.__tourPreparation()};},
 async lifecycle(){this.recording=false;manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
  const shots=sceneryShots(layout,stage.aspect),future=shots.find(s=>!stage.hasShot(s));
  if(!future)throw Error('Need an uncached future shot');
  stage.preload(future,true);const requested=stage.__tourPreparation();
  const source=stage.shot,fallback={...source,id:'review:fallback',sourceId:source.id,sourceShot:source,bridge:true};
  if(!stage.commitShot(fallback))throw Error('The prepared fallback must be selectable');
  const bridged=stage.__tourPreparation();
  await stage.prime(future);if(!stage.commitShot(future))throw Error('The priority view must finish and become selectable');
  const committed=stage.__tourPreparation();
  stage.preload(future,true);stage.cancelPreload();const cancelled=stage.__tourPreparation();
  stage.preload(future,true);stage.setShot(hero());const replaced=stage.__tourPreparation();
  stage.preload(future,true);return{future:future.id,requested,bridged,committed,cancelled,replaced};},
 finish(){this.recording=false;}
};
const tourRender=stage.render;stage.render=function(...args){const result=tourRender.apply(this,args);if(result)__tourReview.sample();return result;};
`;
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
let page,frame;
try{
 const context=await browser.newContext(profile==='phone'?{...devices['iPhone 13'],reducedMotion:'no-preference'}:{viewport:{width:1680,height:1050},deviceScaleFactor:2,reducedMotion:'no-preference'});
 await blockPreviewTelemetry(context);
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:crowd,stores:[]}}));
 await context.route('**/kaubamaja3d/atrium/mall.js',async r=>r.fulfill({contentType:'text/javascript',body:await readFile('public/kaubamaja3d/atrium/mall.js','utf8')+hook}));
 await context.route('**/kaubamaja3d/atrium/mall-renderer.js',async r=>{
  const body=(await readFile('public/kaubamaja3d/atrium/mall-renderer.js','utf8')).replace('return{renderer,architecture',
   "return{__tourPreparation:()=>({priority:priorityShot?.id||null,pending:pending?.shot.id||null,queued:queued.map(s=>s.id)}),renderer,architecture");
  await r.fulfill({contentType:'text/javascript',body});
 });
 page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
 await page.goto(origin+'/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.locator('.directory-mall[data-state=ready][data-revealed=true]').waitFor({timeout:120000});
 frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
 await page.locator('.directory-mall').press('f');await page.locator('.directory-mall[data-fullscreen=true]').waitFor();
 const shots=await frame.evaluate(()=>__tourReview.start()),target=Number(process.env.TOUR_SHOTS)||(profile==='phone'?12:shots.length+2);
 report.expected=shots;let data,previousCursor=-1,lastAdvance=Date.now();const started=Date.now();
 do{
  await page.waitForTimeout(20000);data=await frame.evaluate(()=>__tourReview.read());
  if(data.cursor!==previousCursor){previousCursor=data.cursor;lastAdvance=Date.now();}
  assert.ok(Date.now()-lastAdvance<45000,'The tour must advance rather than alternate fallback shots indefinitely');
  assert.deepEqual(data.losses,[],'A ready next shot must survive later lookahead');
  assert.ok(data.samples.every(s=>s.bytes<=s.budget),'The existing memory limit must hold');
  assert.ok(Date.now()-started<560000,'The complete tour has a bounded completion time');
  await writeFile(out+'/progress.json',JSON.stringify(data,null,2));
  console.log(JSON.stringify({profile,cursor:data.cursor,target,shot:data.state.shot,bridges:data.cuts.filter(c=>c.bridge).length,fps:data.state.fps}));
 }while(data.cursor<target);
 await frame.evaluate(()=>__tourReview.finish());
 const intended=data.cuts.filter(c=>c.cinema&&!c.bridge);
 assert.deepEqual(intended.slice(0,Math.min(shots.length,target)).map(s=>s.source),shots.slice(0,Math.min(shots.length,target)).map(s=>s.id));
 if(profile!=='phone')assert.ok(intended[shots.length].id.includes(':pass:1'),'The second pass starts after all first-pass shots');
 assert.ok(data.samples.every(s=>s.quality===4),'Lookahead pressure must not lower visual quality');
 report.tour={seconds:(Date.now()-started)/1000,total:shots.length,visited:Math.min(data.cursor,shots.length),
  secondPass:data.cursor>shots.length,bridges:data.cuts.filter(c=>c.bridge).length,losses:data.losses,
  maxCacheBytes:Math.max(...data.samples.map(s=>s.bytes)),budget:data.state.quality.cache.budget};
 await page.locator('.directory-mall').screenshot({path:out+'/tour.png'});
 // Visitor updates must preserve the configured presentation mode.
 crowd=1;const arrivalAt=Date.now();
 if(data.cameraMode==='activity')await frame.waitForFunction(()=>{const s=__atrium.state;return s.people===1&&s.director.subjectId&&!s.shot.startsWith('scenery:');},null,{timeout:15000});
 else await frame.waitForFunction(()=>__atrium.state.people===1&&__atrium.state.shot.startsWith('scenery:'),null,{timeout:15000});
 report.visitor={ms:Date.now()-arrivalAt,state:await frame.evaluate(()=>__tourReview.read())};
 if(data.cameraMode==='activity')assert.ok(!report.visitor.state.preparation.priority?.startsWith('scenery:'),'Visitor activity releases scenery preparation');
 report.lifecycle=await frame.evaluate(()=>__tourReview.lifecycle());
 assert.equal(report.lifecycle.requested.priority,report.lifecycle.future);
 assert.equal(report.lifecycle.bridged.priority,report.lifecycle.future,'A fallback cut preserves the planned next shot');
 assert.equal(report.lifecycle.committed.priority,null,'The intended cut releases its preparation reservation');
 assert.equal(report.lifecycle.cancelled.priority,null);assert.equal(report.lifecycle.cancelled.pending,null);assert.deepEqual(report.lifecycle.cancelled.queued,[]);
 assert.equal(report.lifecycle.replaced.priority,null);
 await page.setViewportSize(profile==='phone'?{width:844,height:390}:{width:1460,height:920});
 await page.waitForTimeout(500);
 report.resized=await frame.evaluate(()=>__tourReview.read());
 assert.equal(report.resized.preparation.priority,null,'Resize discards the old future-shot reservation');
 assert.ok(report.resized.state.quality.cache.bytes<=report.resized.state.quality.cache.budget);
 assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=error.message;if(frame)report.lastState=await frame.evaluate(()=>__tourReview.read()).catch(()=>null);throw error;}
finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
