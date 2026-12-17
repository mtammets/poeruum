/* global __shotStart */
import assert from 'node:assert/strict';
import {chromium,webkit,devices} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const profile=process.env.START_PROFILE||'desktop',out=`output/camera-start-20261216/${profile}`;
await mkdir(out,{recursive:true});
const report={profile,localOnly:true,errors:[],cases:[]};
const hook=`
window.__shotStart={stage,samples:[],record:false,
 stop(){manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();},
 async prepare(){
  this.stop();this.overview=hero();this.flight=sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:drone-atrium-diagonal');
  await stage.prime(this.overview);await stage.prime(this.flight);
  stage.commitShot(this.flight);stage.render(null,1/30);
 },
 async run(mode){
  this.stop();this.record=false;await stage.prime(this.overview);await stage.prime(this.flight);
  stage.commitShot(this.overview);stage.render(null,1/30);
  // An explicit camera request starts baking, but a ready edit supersedes it.
  // The pending image must remain cacheable without changing the later take.
  const obsolete={...this.overview,id:'review:obsolete:'+mode,fov:42,x:1};
  stage.setShot(obsolete);
  stage.prepareNext(1000/30,0);
  const pending=stage.__startPending();
  if(mode==='set')stage.setShot(this.flight);else if(!stage.commitShot(this.flight))throw Error('Flight was not ready');
  stage.render(null,1/30);this.samples=[];this.record=true;
  for(let i=0;i<110;i++){
   stage.prepareNext(1000/30,0);stage.render(null,1/30);
   if(i%2===0)await new Promise(requestAnimationFrame);
  }
  this.record=false;
  const flight=this.samples,obsoleteCached=stage.hasShot(obsolete);
  stage.commitShot(this.overview);stage.render(null,0);
  this.samples=[];this.record=true;
  stage.render(null,0);for(let i=0;i<30;i++)stage.render(null,1/30);
  this.record=false;
  return{mode,pending,obsoleteCached,flight,overview:this.samples,expected:{flight:this.flight.id,overview:this.overview.id,fov:this.overview.fov,startZoom:this.overview.motion.startZoom}};
 },
 read(){return{shot:stage.shot.id,framing:stage.diagnostics.framing,eye:stage.camera.position.toArray()};}
};
const shotStartRender=stage.render;
stage.render=function(subject,dt){
 const result=shotStartRender(subject,dt);
 if(result&&__shotStart.record){const p=stage.project(layout.garden.x,6.6,layout.garden.z);
  __shotStart.samples.push({id:stage.shot.id,dt,zoom:stage.diagnostics.framing.zoom,fov:stage.camera.fov,
   projection:stage.camera.projectionMatrix.toArray(),point:[p.x,p.y,p.z],age:stage.diagnostics.cinema?.age});
 }
 return result;
};`;
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
try{
 const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1680,height:1050},deviceScaleFactor:2});
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 await context.route('**/kaubamaja3d/atrium/mall.js',async r=>r.fulfill({contentType:'text/javascript',body:await readFile('public/kaubamaja3d/atrium/mall.js','utf8')+hook}));
 await context.route('**/kaubamaja3d/atrium/mall-renderer.js',async r=>{
  const body=(await readFile('public/kaubamaja3d/atrium/mall-renderer.js','utf8')).replace('return{renderer,architecture','return{__startPending:()=>pending?{id:pending.shot.id,activate:pending.activate,tile:pending.tile}:null,renderer,architecture');
  await r.fulfill({contentType:'text/javascript',body});
 });
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
 await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
 await frame.evaluate(()=>__shotStart.stop());
 await page.locator('.directory-mall__fullscreen').click();await page.locator('.directory-mall[data-fullscreen=true]').waitFor();
 await frame.evaluate(()=>__shotStart.prepare());
 for(const mode of['commit','set']){
  const result=await frame.evaluate(mode=>__shotStart.run(mode),mode);
  await writeFile(`${out}/${mode}-frames.json`,JSON.stringify(result));
  assert.equal(result.pending?.activate,true,'Exercise an unfinished explicit camera request');
  assert.ok(result.obsoleteCached,'The obsolete background actually completed');
  assert.ok(result.flight.every(f=>f.id===result.expected.flight),'A completed obsolete background must never take over the current shot');
  assert.ok(Math.abs(result.flight[0].age-2/30)<1e-8,'A repeated flight starts a fresh take after another camera has been shown');
  assert.ok(result.overview.every(f=>f.id===result.expected.overview&&f.fov===result.expected.fov),'The overview must keep its selected lens from its first frame');
  assert.equal(result.overview[0].zoom,result.expected.startZoom,'Returning from a flight starts a fresh overview take, including while paused');
  const speeds=result.overview.slice(1).map((f,i)=>Math.hypot(f.point[0]-result.overview[i].point[0],f.point[1]-result.overview[i].point[1])/f.dt);
  assert.ok(Math.min(...speeds)>0);assert.ok(Math.max(...speeds)/Math.min(...speeds)<1.001,'The overview must not jump in its first moving frames');
  report.cases.push({mode,frames:result.flight.length+result.overview.length,minSpeed:Math.min(...speeds),maxSpeed:Math.max(...speeds),obsoleteCached:true});
 }
 await page.locator('.directory-mall').screenshot({path:out+'/overview.png'});
 assert.deepEqual(report.errors,[]);report.passed=true;console.log(JSON.stringify(report));
}catch(error){report.failure=error.message;throw error;}
finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
