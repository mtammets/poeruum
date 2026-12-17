/* global __facadeAngles, __atrium */
import {chromium,webkit,devices} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const profile=process.env.FACADE_ANGLES_PROFILE||'desktop',out=`output/facade-angles-20261216/${profile}`;
const report={profile,localOnly:true,views:[],errors:[]};await mkdir(out,{recursive:true});
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
const hook=`window.__facadeAngles={
 async view(name){
  manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
  // Keep the original close-up as a regression fixture even when the
  // recurring overview moves inside the building.
  const close=side=>({id:'facade-check:close:'+side,x:0,z:-3,height:4.8,offset:[side*9,6.1,18.5],perspective:true,fov:56,role:'overview',motion:{zoom:1}});
  const views={
   left:close(-1),right:close(1),
   inside:{id:'facade-check:inside',x:0,z:10.6,height:8.6,offset:[-7,0,-18],perspective:true,fov:48,motion:{zoom:1}},
   away:{id:'facade-check:away',x:-9,z:40,height:10.9,offset:[0,0,-24.5],perspective:true,fov:56,motion:{zoom:1}},
   facade:sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:facade')
  };
  const shot=views[name];await stage.prime(shot);stage.setShot(shot);stage.render(null,0);doors.setPlayback(false);doors.update(simulation,0,time);stage.render(null,0);return this.read();
 },
 read(){return{shot:stage.shot.id,space:stage.shot.space||null,eye:stage.camera.position.toArray(),facade:doors.facade,panorama:doors.panorama,ceiling:doors.ceiling,count:stage.life.children.filter(m=>m.name==='Transparent facade LED').length,glError:stage.renderer.getContext().getError()};},
 play(value){manual=true;paused=!value;doors.setPlayback(value);}
};`;
try{
 for(const phase of profile==='desktop'?['before','after']:['after']){
  const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1680,height:1180}});
  await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
  const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
  if(phase==='before'){
   const body=await readFile('output/facade-angles-20261216/before-source/web/mall-facade-screen.js','utf8');
   await context.route('**/kaubamaja3d/atrium/mall-facade-screen.js',r=>r.fulfill({contentType:'text/javascript',body}));
  }
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
  await page.addStyleTag({content:'.directory-mall{height:'+(profile==='phone'?600:900)+'px!important;aspect-ratio:auto!important}'});
  await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
  const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
  for(const name of phase==='before'?['left']:['left','right','inside','away','facade']){
   const state=await frame.evaluate(name=>__facadeAngles.view(name),name),expected=phase==='after'&&!['inside','away'].includes(name);
   assert.equal(state.facade.visible,expected,phase+' '+name);assert.equal(state.facade.playing,false);assert.equal(state.facade.source,'christmas-facade-v6');assert.equal(state.count,1);assert.equal(state.glError,0);
   if(['left','right'].includes(name)){assert.equal(state.space,null);assert.ok(state.eye[2]>state.facade.bounds.z);}
   await page.locator('.directory-mall').screenshot({path:`${out}/${phase}-${name}.png`});report.views.push({phase,name,...state});console.log(phase+' '+name);
  }
  if(phase==='after'){
   await frame.evaluate(()=>__facadeAngles.view('left'));await page.emulateMedia({reducedMotion:'no-preference'});await frame.evaluate(()=>__facadeAngles.play(true));
   await frame.waitForFunction(()=>__atrium.facade.playing&&__atrium.facade.ready&&__atrium.facade.time>1,null,{timeout:30000});
   const first=await frame.evaluate(()=>__facadeAngles.read());await page.waitForTimeout(900);const second=await frame.evaluate(()=>__facadeAngles.read());
   assert.ok(second.facade.time>first.facade.time+.3);assert.ok(second.facade.textureVersion>first.facade.textureVersion);assert.equal(second.facade.muted,true);assert.equal(second.panorama.videoDecoders,0);assert.equal(second.ceiling.videoDecoders,0);report.motion={first:first.facade,second:second.facade};
   await page.locator('.directory-mall').screenshot({path:`${out}/after-left-playing.png`});
   await frame.evaluate(()=>__facadeAngles.play(false));await page.waitForTimeout(150);const frozen=await frame.evaluate(()=>__atrium.facade.time);await page.waitForTimeout(350);assert.ok(Math.abs((await frame.evaluate(()=>__atrium.facade.time))-frozen)<.05);report.pause=true;
   await page.emulateMedia({reducedMotion:'reduce'});await frame.evaluate(()=>__facadeAngles.play(true));await page.waitForTimeout(150);assert.equal((await frame.evaluate(()=>__atrium.facade.playing)),false);report.reducedMotion=true;
   await page.emulateMedia({reducedMotion:'no-preference'});
   for(const name of ['inside','away']){await frame.evaluate(name=>__facadeAngles.view(name),name);await frame.evaluate(()=>__facadeAngles.play(true));await page.waitForTimeout(200);const state=await frame.evaluate(()=>__facadeAngles.read());assert.equal(state.facade.visible,false);assert.equal(state.facade.playing,false);}
   report.hiddenFacesStopPlayback=true;
  }
  await context.close();
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=error.message;throw error;}finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
