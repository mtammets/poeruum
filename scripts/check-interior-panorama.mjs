/* global window, document, __panoramaCheck, __atrium */
import {chromium,webkit,devices} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {INTERIOR_PANORAMA_MEDIA as media} from '../public/kaubamaja3d/atrium/interior-panorama-media.js';
const profile=process.env.PANORAMA_PROFILE||'desktop',origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
const out=process.env.PANORAMA_OUTPUT||`output/interior-panorama/${profile}`;await mkdir(out,{recursive:true});
const profiles={desktop:{engine:chromium,launch:{channel:'chrome'},options:{viewport:{width:1680,height:1050}}},phone:{engine:webkit,launch:{},options:devices['iPhone 13']},tablet:{engine:webkit,launch:{},options:devices['iPad Pro 11']}};
const config=profiles[profile],browser=await config.engine.launch({headless:true,...config.launch}),report={profile,origin,errors:[]};
const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
const hook=`window.__panoramaCheck={
 async shot(kind='cafe'){manual=true;scenery.reset(stage);stage.cancelPreload();const shot=kind==='outside'?sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:facade'):kind==='overview'?sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:atrium'):kind==='cafe'?sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:cafe'):kind==='west'?{id:'review-panorama-west',x:-35.4,z:-2,height:8.4,offset:[10,0,9],perspective:true,fov:66,motion:{zoom:1}}:{id:'review-panorama-front',x:0,z:10.6,height:8.6,offset:[-7,0,-18],perspective:true,fov:48,motion:{zoom:1}};await stage.prime(shot);stage.setShot(shot);return shot.id;},
 count(){return stage.life.children.filter(m=>m.name==='Interior panoramic LED').length;}
};`;
try{
 const context=await browser.newContext(config.options);
 const panoramaSource=await readFile('public/kaubamaja3d/atrium/mall-interior-panorama.js','utf8');
 await context.route('**/kaubamaja3d/atrium/mall-interior-panorama.js',r=>r.fulfill({contentType:'text/javascript',body:panoramaSource.replace('const source=new URL','window.__panoramaVideo=video;const source=new URL')}));
 if(process.env.PANORAMA_FORWARDED_HOST)await context.route(origin+'/**',r=>r.continue({headers:{...r.request().headers(),'x-forwarded-host':process.env.PANORAMA_FORWARDED_HOST}}));
 await context.route('**/rest/v1/rpc/get_directory_presentation',r=>r.fulfill({json:{view:'3d',revision:0}}));
 await context.route('**/rest/v1/rpc/get_directory_campaign_v2',r=>r.fulfill({json:{theme:'christmas',mode:'off',revision:2,serverNow:new Date().toISOString()}}));
 await context.route('**/functions/v1/**',r=>r.fulfill({json:{ok:true}}));
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 await context.route('**/api/mall/radio',r=>r.fulfill({json:{version:1,state:'unavailable',observedAt:null,serverNow:new Date().toISOString()}}));
 await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))report.errors.push(m.text());});
 await page.goto(origin+'/?theme=default&mall=3d');await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:90000});
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));await frame.waitForFunction(()=>window.__panoramaCheck);
 const shot=await frame.evaluate(()=>__panoramaCheck.shot());await frame.waitForFunction(id=>__atrium.state.shot===id&&!__atrium.state.preparingShot&&!__atrium.state.quality.replacingView,shot,{timeout:60000});
 await frame.waitForFunction(()=>__atrium.panorama.ready&&__atrium.panorama.time>3,{timeout:30000});
 report.initial=await frame.evaluate(()=>({panorama:__atrium.panorama,state:__atrium.state,count:__panoramaCheck.count()}));assert.equal(report.initial.count,1);assert.equal(report.initial.panorama.muted,true);assert.equal(report.initial.panorama.failed,false);assert.equal(report.initial.panorama.panes,72);
 assert.equal(report.initial.panorama.source,media.version);assert.equal(report.initial.panorama.duration,media.seconds);assert.deepEqual(report.initial.panorama.resolution,[media.atlasWidth,media.atlasHeight]);
 await page.locator('.directory-mall').screenshot({path:out+'/cafe.png'});
 await page.waitForTimeout(6000);report.playing=await frame.evaluate(()=>__atrium.panorama);assert.ok(report.playing.time>report.initial.panorama.time);assert.ok(report.playing.textureVersion>report.initial.panorama.textureVersion);await page.locator('.directory-mall').screenshot({path:out+'/cafe-moving.png'});
 if(media.seconds>=72){
  report.stories=[];
  for(const [name,time] of [['shops',33],['invitation',41],['city',58]]){
   await frame.waitForFunction(()=>window.__panoramaVideo?.readyState>=2&&!__atrium.state.quality.replacingView);
   await frame.evaluate(time=>{window.__panoramaVideo.currentTime=time;},time);
   await frame.waitForFunction(time=>{const v=window.__panoramaVideo;return !v.seeking&&v.readyState>=2&&v.currentTime>time;},time);await page.waitForTimeout(300);
   const state=await frame.evaluate(()=>__atrium.panorama);assert.equal(state.artworkDepth,name==='city'?0:1);report.stories.push({name,state});await page.locator('.directory-mall').screenshot({path:out+'/'+name+'.png'});
  }
 }
 await page.locator('.directory-mall').press('Space');await frame.waitForFunction(()=>__atrium.state.paused&&!__atrium.panorama.playing);const frozen=await frame.evaluate(()=>__atrium.panorama.time);await page.waitForTimeout(700);assert.ok(Math.abs((await frame.evaluate(()=>__atrium.panorama.time))-frozen)<.1);
 await page.locator('.directory-mall').press('Space');await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(300);report.reduced=await frame.evaluate(()=>__atrium.panorama);assert.equal(report.reduced.playing,false);assert.equal(report.reduced.reducedMotion,true);
 await page.emulateMedia({reducedMotion:'no-preference'});await frame.waitForFunction(()=>__atrium.panorama.playing);
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await frame.waitForFunction(()=>!__atrium.state.active&&!__atrium.panorama.playing);report.offscreen=await frame.evaluate(()=>__atrium.panorama);
 await page.locator('.directory-mall').scrollIntoViewIfNeeded();await frame.waitForFunction(()=>__atrium.panorama.playing);
 for(const kind of ['front','west','overview','outside']){
  const id=await frame.evaluate(kind=>__panoramaCheck.shot(kind),kind);await frame.waitForFunction(id=>__atrium.state.shot===id&&!__atrium.state.preparingShot,id,{timeout:60000});await page.waitForTimeout(500);
  report[kind]=await frame.evaluate(()=>({panorama:__atrium.panorama,facade:__atrium.facade}));
  if(kind==='outside'){assert.equal(report[kind].panorama.visible,false);assert.equal(report[kind].panorama.playing,false);assert.equal(report[kind].facade.failed,false);}
  else{assert.equal(report[kind].panorama.playing,true);assert.equal(report[kind].facade.playing,false);}
  await page.locator('.directory-mall').screenshot({path:out+'/'+kind+'.png'});
 }

 assert.deepEqual(report.errors,[]);report.passed=true;await writeFile(out+'/verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify({profile,passed:true,initial:report.initial.panorama,playing:report.playing}));
}finally{await browser.close();}
