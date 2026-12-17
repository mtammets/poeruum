/* global __alignment, __alignmentChecks */
import assert from 'node:assert/strict';
import {chromium,webkit,devices} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const profile=process.env.ALIGNMENT_PROFILE||'desktop',out=`output/render-alignment-20261216/${profile}`;
await mkdir(out,{recursive:true});
const report={profile,localOnly:true,samples:[],errors:[]};
// Only inspection hooks are injected. The normal renderer, incremental bake,
// director, fullscreen controls and frame loop execute the production code.
const hook=`
import * as ReviewT from '../vendor/three.module.min.js';
window.__alignment={stage,planned:null,
 manual(){manual=true;paused=false;scenery.reset(stage);stage.cancelPreload();},
 plan(id){this.manual();this.planned=id==='overview'?hero():sceneryShots(layout,stage.aspect).find(s=>s.id===id);stage.preload(this.planned,true);return{ready:stage.hasShot(this.planned),fov:this.planned.fov,shot:stage.shot};},
 commit(){return stage.commitShot(this.planned);},
 pause(value){paused=value;},
 automatic(id){scenery.reset(stage,{forgetSequence:true});scenery.cursor=sceneryShots(layout,stage.aspect).findIndex(s=>s.id===id);manual=false;paused=false;directCamera(true);},
 read(){return{shot:stage.shot.id,fov:stage.camera.fov,eye:stage.camera.position.toArray(),...stage.diagnostics};}
};
window.__alignmentChecks={frames:0,maxErrorPixels:0,failures:[],shots:{}};
const alignedRender=stage.render;
stage.render=function(...args){
 const rendered=alignedRender.apply(this,args),image=stage.__reviewImage();
 if(rendered&&image?.verification){
  const checks=window.__alignmentChecks,projection=new ReviewT.Matrix4().fromArray(image.verification.vp),crop=image.framing;
  const points=[[layout.garden.x,3.8,layout.garden.z],[layout.garden.x,6.6,layout.garden.z],[7.1,3,-2],[-8,7.5,-15],[0,11.55,-4]];
  let error=0;
  for(const p of points){
   const source=new ReviewT.Vector3(...p).applyMatrix4(projection),live=stage.project(...p);
   if(source.z< -1||source.z>1||Math.abs(source.x)>2||Math.abs(source.y)>2)continue;
   const x=(source.x-2*crop.x)*crop.zoom,y=(source.y-2*crop.y)*crop.zoom;
   error=Math.max(error,Math.hypot((x-live.x)*innerWidth/2,(y-live.y)*innerHeight/2));
  }
  checks.frames++;checks.maxErrorPixels=Math.max(checks.maxErrorPixels,error);checks.shots[stage.shot.id]=(checks.shots[stage.shot.id]||0)+1;
  if(error>.05&&checks.failures.length<20)checks.failures.push({shot:stage.shot.id,error,liveFov:stage.camera.fov,bakedFov:image.verification.fov});
 }
 return rendered;
};`;
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
try{
 const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1680,height:1050},deviceScaleFactor:2});
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 await context.route('**/kaubamaja3d/atrium/mall.js',async r=>r.fulfill({contentType:'text/javascript',body:await readFile('public/kaubamaja3d/atrium/mall.js','utf8')+hook}));
 await context.route('**/kaubamaja3d/atrium/mall-renderer.js',async r=>{
  let body=await readFile('public/kaubamaja3d/atrium/mall-renderer.js','utf8');
  body=body.replace('return{renderer,architecture','return{__reviewImage:()=>displayed,renderer,architecture');
  body=body.replace('renderer.setRenderTarget(tileBuffer);renderer.clear();renderer.render(architecture,camera);',`
   const bakedCamera=camera.clone();bakedCamera.clearViewOffset();bakedCamera.updateProjectionMatrix();bakedCamera.updateMatrixWorld();
   const vp=new T.Matrix4().multiplyMatrices(bakedCamera.projectionMatrix,bakedCamera.matrixWorldInverse).toArray();
   if(work.verification&&vp.some((v,i)=>Math.abs(v-work.verification.vp[i])>1e-10))throw Error('Camera changed during tiled background preparation');
   work.verification={vp,fov:bakedCamera.fov};
   renderer.setRenderTarget(tileBuffer);renderer.clear();renderer.render(architecture,camera);`);
  body=body.replace('const result={target:work.target','const result={verification:work.verification,target:work.target');
  body=body.replace('displayed={target,displayShot,aspect:',`displayed={verification:{vp:new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).toArray(),fov:camera.fov},target,displayShot,aspect:`);
  await r.fulfill({contentType:'text/javascript',body});
 });
 const page=await context.newPage();page.setDefaultTimeout(90000);
 page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
 await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
 await frame.evaluate(()=>__alignment.manual());
 const settled=()=>frame.waitForFunction(()=>!__alignment.stage.needsFrame);
 const capture=async name=>{
  await page.waitForTimeout(500);await page.locator('.directory-mall').screenshot({path:`${out}/${name}.png`});
  const state=await frame.evaluate(()=>__alignment.read());report.samples.push({name,...state});assert.ok(state.quality.cache.bytes<=state.quality.cache.budget);report.alignment=await frame.evaluate(()=>__alignmentChecks);await writeFile(out+'/verification.json',JSON.stringify(report,null,2));console.log(profile,name,state.shot);
 };
 const choose=async id=>{
  await frame.evaluate(id=>__alignment.plan(id),id);
  await frame.waitForFunction(()=>__alignment.stage.hasShot(__alignment.planned));
  assert.equal(await frame.evaluate(()=>__alignment.commit()),true);
 };
 await capture('embedded');
 await page.locator('.directory-mall__fullscreen').click({force:true});await page.locator('.directory-mall[data-fullscreen=true]').waitFor();await settled();await capture('fullscreen-retained-lens');
 const plan=await frame.evaluate(()=>__alignment.plan('overview'));
 if(plan.fov!==plan.shot.fov){assert.equal(plan.ready,false);assert.equal(await frame.evaluate(()=>__alignment.commit()),false);report.staleLensRefused=true;}
 await frame.waitForFunction(()=>__alignment.stage.hasShot(__alignment.planned));assert.equal(await frame.evaluate(()=>__alignment.commit()),true);
 await capture('fullscreen-new-lens');
 await choose('scenery:drone-atrium-diagonal');await page.waitForTimeout(2500);await capture('indoor-flight');
 await choose('overview');await capture('return-to-overview');
 // Freeze a cinematic take, then resize: the retained photograph and its live
 // objects must keep their saved camera until new anchors are complete.
 await choose('scenery:drone-east-arc');await page.waitForTimeout(600);
 await frame.evaluate(()=>__alignment.pause(true));
 await page.setViewportSize(profile==='phone'?{width:844,height:390}:{width:1280,height:800});await settled();await capture('resized-cinema');
 await frame.evaluate(()=>__alignment.pause(false));
 await page.locator('.directory-mall__fullscreen').click({force:true});await page.locator('.directory-mall:not([data-fullscreen=true])').waitFor();await settled();
 await choose('overview');await capture('exit-fullscreen');
 await frame.evaluate(()=>__alignment.automatic('scenery:drone-gallery-cross'));
 await frame.waitForFunction(()=>__alignment.stage.shot.id==='scenery:drone-gallery-cross');await page.waitForTimeout(1500);await capture('automatic-indoor-flight');
 report.alignment=await frame.evaluate(()=>__alignmentChecks);
 assert.ok(report.alignment.frames>50);assert.deepEqual(report.alignment.failures,[]);assert.ok(report.alignment.maxErrorPixels<.05);assert.deepEqual(report.errors,[]);
 report.passed=true;
}catch(error){report.failure=error.message;throw error;}finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
