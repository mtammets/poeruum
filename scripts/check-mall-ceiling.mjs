/* global window, document, __ceilingCheck, __atrium */
import {chromium,webkit,devices} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const profile=process.env.CEILING_PROFILE||'desktop',origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
const out=process.env.CEILING_OUTPUT||`output/led-ceiling-transparent/${profile}`;await mkdir(out,{recursive:true});
const profiles={desktop:{engine:chromium,launch:{channel:'chrome'},options:{viewport:{width:1680,height:1050}}},phone:{engine:webkit,launch:{},options:devices['iPhone 13']},tablet:{engine:webkit,launch:{},options:devices['iPad Pro 11']}};
const config=profiles[profile],browser=await config.engine.launch({headless:true,...config.launch}),report={profile,origin,errors:[],stories:[]};
const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
const hook=`window.__ceilingCheck={
 async shot(kind='cafe'){manual=true;scenery.reset(stage);stage.cancelPreload();const shot=kind==='ceiling-only'?{id:'review-ceiling-only',x:0,z:-8,height:11.475,offset:[0,-4,.01],perspective:true,fov:64,motion:{zoom:1}}:kind==='up'?{id:'review-ceiling',x:0,z:-9,height:10.8,offset:[7,-3.6,15],perspective:true,fov:66,motion:{zoom:1}}:sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:'+({cafe:'cafe',overview:'atrium',outside:'facade'}[kind]));await stage.prime(shot);stage.setShot(shot);return shot.id;},
 inspect(){const meshes=stage.life.children.filter(m=>m.name==='Ceiling panoramic LED');const wall=stage.life.children.find(m=>m.name==='Interior panoramic LED');return{count:meshes.length,triangles:meshes[0].geometry.attributes.position.count/3,transparent:meshes[0].material.transparent,depthWrite:meshes[0].material.depthWrite,sharedFilm:meshes[0].material.uniforms.film===wall.material.uniforms.film,sharedDepth:meshes[0].material.uniforms.artworkDepth===wall.material.uniforms.artworkDepth};}
};`;
try{
 const context=await browser.newContext(config.options);
 await context.route('**/rest/v1/rpc/get_directory_presentation',r=>r.fulfill({json:{view:'3d',revision:0}}));
 await context.route('**/rest/v1/rpc/get_directory_campaign_v2',r=>r.fulfill({json:{theme:'christmas',mode:'off',revision:2,serverNow:new Date().toISOString()}}));
 await context.route('**/functions/v1/**',r=>r.fulfill({json:{ok:true}}));
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 await context.route('**/api/mall/radio',r=>r.fulfill({json:{version:1,state:'unavailable',observedAt:null,serverNow:new Date().toISOString()}}));
 await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
 const panoramaSource=await readFile('public/kaubamaja3d/atrium/mall-interior-panorama.js','utf8');
 await context.route('**/kaubamaja3d/atrium/mall-interior-panorama.js',r=>r.fulfill({contentType:'text/javascript',body:panoramaSource.replace('const source=new URL','window.__panoramaVideo=video;const source=new URL')}));
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))report.errors.push(m.text());});
 await page.goto(origin+'/?theme=default&mall=3d');await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:90000});
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));await frame.waitForFunction(()=>window.__ceilingCheck);
 const show=async kind=>{const id=await frame.evaluate(kind=>__ceilingCheck.shot(kind),kind);await frame.waitForFunction(id=>__atrium.state.shot===id&&!__atrium.state.preparingShot&&!__atrium.state.quality.replacingView,id,{timeout:60000});await page.waitForTimeout(300);};
 const state=()=>frame.evaluate(()=>({ceiling:__atrium.ceiling,scene:__atrium.state,panorama:__atrium.panorama,facade:__atrium.facade,geometry:__ceilingCheck.inspect()}));
 await show('cafe');await page.waitForTimeout(3000);report.initial=await state();
 assert.equal(report.initial.geometry.count,1);assert.equal(report.initial.geometry.triangles,report.initial.ceiling.rectangles*2);assert.equal(report.initial.ceiling.videoDecoders,0);assert.equal(report.initial.ceiling.visible,true);
 assert.equal(report.initial.geometry.transparent,true);assert.equal(report.initial.geometry.depthWrite,false);assert.equal(report.initial.geometry.sharedFilm,true);assert.equal(report.initial.geometry.sharedDepth,true);
 for(const [name,time] of [['brand',3],['shops',33],['city',58]]){
  await frame.waitForFunction(()=>window.__panoramaVideo?.readyState>=2);
  await frame.evaluate(time=>{window.__panoramaVideo.currentTime=time;},time);
  await frame.waitForFunction(time=>{const v=window.__panoramaVideo;return !v.seeking&&v.readyState>=2&&v.currentTime>time;},time);await page.waitForTimeout(300);
  const sample=await state();assert.equal(sample.ceiling.source,sample.panorama.source);assert.ok(Math.abs(sample.ceiling.time-sample.panorama.time)<.01);assert.equal(sample.ceiling.textureVersion,sample.panorama.textureVersion);report.stories.push({name,...sample});
  await page.locator('.directory-mall').screenshot({path:out+'/ceiling-'+name+'.png'});
 }
 await show('up');report.up=await state();assert.equal(report.up.ceiling.visible,true);await page.locator('.directory-mall').screenshot({path:out+'/ceiling-up.png'});
 await show('ceiling-only');await page.waitForTimeout(1000);report.ceilingOnly=await state();assert.equal(report.ceilingOnly.panorama.visible,false);assert.equal(report.ceilingOnly.ceiling.playing,true);const start=report.ceilingOnly.ceiling.time;await page.waitForTimeout(1000);assert.ok((await state()).ceiling.time>start+.5);await page.locator('.directory-mall').screenshot({path:out+'/ceiling-only.png'});
 await page.locator('.directory-mall').press('Space');await frame.waitForFunction(()=>__atrium.state.paused&&!__atrium.ceiling.active);const frozen=await frame.evaluate(()=>__atrium.ceiling.time);await page.waitForTimeout(750);assert.equal(await frame.evaluate(()=>__atrium.ceiling.time),frozen);
 await page.locator('.directory-mall').press('Space');await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(500);report.reduced=await state();const reducedTime=report.reduced.ceiling.time;await page.waitForTimeout(750);assert.equal(await frame.evaluate(()=>__atrium.ceiling.time),reducedTime);
 await page.emulateMedia({reducedMotion:'no-preference'});await frame.waitForFunction(()=>__atrium.ceiling.active&&__atrium.ceiling.time>0);
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await frame.waitForFunction(()=>!__atrium.state.active&&!__atrium.ceiling.active);const offscreen=await frame.evaluate(()=>__atrium.ceiling.time);await page.waitForTimeout(500);assert.equal(await frame.evaluate(()=>__atrium.ceiling.time),offscreen);
 await page.locator('.directory-mall').scrollIntoViewIfNeeded();
 for(const kind of ['overview','outside']){await show(kind);report[kind]=await state();if(kind==='outside'){assert.equal(report[kind].ceiling.visible,false);assert.equal(report[kind].panorama.playing,false);}await page.locator('.directory-mall').screenshot({path:out+'/ceiling-'+kind+'.png'});}
 assert.deepEqual(report.errors,[]);report.passed=true;
 console.log(JSON.stringify({profile,passed:true,geometry:report.initial.geometry,ceiling:report.initial.ceiling,sharedFrame:true}));
}finally{await writeFile(out+'/ceiling-verification.json',JSON.stringify(report,null,2));await browser.close();}
