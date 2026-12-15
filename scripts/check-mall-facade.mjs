/* global window, __facadeCheck, __atrium */
import {chromium,webkit,devices} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const profile=process.env.FACADE_PROFILE||'desktop',origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
const out=`output/facade-christmas/${profile}`;await mkdir(out,{recursive:true});
const profiles={desktop:{engine:chromium,launch:{channel:'chrome'},options:{viewport:{width:1680,height:1050}}},phone:{engine:webkit,launch:{},options:devices['iPhone 13']},tablet:{engine:webkit,launch:{},options:devices['iPad Pro 11']}};
const config=profiles[profile],browser=await config.engine.launch({headless:true,...config.launch}),report={profile,errors:[]};
const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
const hook=`window.__facadeCheck={
 async shot(inside=false){manual=true;scenery.reset(stage);stage.cancelPreload();const shot=inside?{id:'review-facade-inside',x:0,z:10.6,height:8.6,offset:[-7,0,-18],perspective:true,fov:48,motion:{zoom:1}}:sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:facade');await stage.prime(shot);stage.setShot(shot);return shot.id;},
 pause(value){paused=value;},
 count(){return stage.life.children.filter(m=>m.name==='Transparent facade LED').length;}
};`;
try{
 const context=await browser.newContext(config.options);
 if(process.env.FACADE_FORWARDED_HOST)await context.route(origin+'/**',r=>r.continue({headers:{...r.request().headers(),'x-forwarded-host':process.env.FACADE_FORWARDED_HOST}}));
 await context.route('**/rest/v1/rpc/get_directory_presentation',r=>r.fulfill({json:{view:'3d',revision:0}}));
 await context.route('**/rest/v1/rpc/get_directory_campaign_v2',r=>r.fulfill({json:{theme:'christmas',mode:'off',revision:2,serverNow:new Date().toISOString()}}));
 await context.route('**/functions/v1/**',r=>r.fulfill({json:{ok:true}}));
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 await context.route('**/api/mall/radio',r=>r.fulfill({json:{version:1,state:'unavailable',observedAt:null,serverNow:new Date().toISOString()}}));
 await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))report.errors.push(m.text());});
 await page.goto(origin+'/?theme=default&mall=3d');await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:90000});
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));await frame.waitForFunction(()=>window.__facadeCheck);
 const shot=await frame.evaluate(()=>__facadeCheck.shot());await frame.waitForFunction(id=>__atrium.state.shot===id&&!__atrium.state.preparingShot&&!__atrium.state.quality.replacingView,shot,{timeout:60000});
 await frame.waitForFunction(()=>__atrium.facade.ready&&__atrium.facade.time>6,{timeout:30000});
 report.initial=await frame.evaluate(()=>({facade:__atrium.facade,state:__atrium.state,count:__facadeCheck.count()}));assert.equal(report.initial.count,1);assert.equal(report.initial.facade.muted,true);assert.equal(report.initial.facade.failed,false);
 await page.locator('.directory-mall').screenshot({path:out+'/outside.png'});
 await page.waitForTimeout(6000);report.playing=await frame.evaluate(()=>__atrium.facade);assert.ok(report.playing.time>report.initial.facade.time);assert.ok(report.playing.textureVersion>report.initial.facade.textureVersion);await page.locator('.directory-mall').screenshot({path:out+'/outside-moving.png'});
 await frame.evaluate(()=>__facadeCheck.pause(true));await page.waitForTimeout(300);const frozen=await frame.evaluate(()=>__atrium.facade.time);await page.waitForTimeout(700);assert.ok(Math.abs((await frame.evaluate(()=>__atrium.facade.time))-frozen)<.1);
 await frame.evaluate(()=>__facadeCheck.pause(false));await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(300);report.reduced=await frame.evaluate(()=>__atrium.facade);assert.equal(report.reduced.playing,false);assert.equal(report.reduced.reducedMotion,true);
 await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForTimeout(500);
 const inside=await frame.evaluate(()=>__facadeCheck.shot(true));await frame.waitForFunction(id=>__atrium.state.shot===id&&!__atrium.state.preparingShot,inside,{timeout:60000});await page.waitForTimeout(300);
 report.inside=await frame.evaluate(()=>__atrium.facade);assert.equal(report.inside.playing,false);await page.locator('.directory-mall').screenshot({path:out+'/inside.png'});
 assert.deepEqual(report.errors,[]);report.passed=true;await writeFile(out+'/verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify({profile,passed:true,initial:report.initial.facade,playing:report.playing}));
}finally{await browser.close();}
