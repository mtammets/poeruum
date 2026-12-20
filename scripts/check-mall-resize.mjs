/* global window */
import assert from 'node:assert/strict';
import {chromium,webkit,devices} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname)&&!new URL(origin).hostname.endsWith('.localhost'))throw Error('Use a local development server');
const output='output/mall-resize';await mkdir(output,{recursive:true});
const hook=`
let holdResize=false;const prepareView=stage.prepareNext.bind(stage);
stage.prepareNext=(...args)=>{if(!holdResize)prepareView(...args);};
window.__resizeCheck={
 async hold(cinema=false){
  holdResize=false;manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
  const shot=cinema?sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:building'):hero();
  await stage.prime(shot);stage.setShot(shot);stage.render(null,0);this.sourceAspect=stage.aspect;holdResize=true;
 },
 resume(){holdResize=false;},
 get ready(){return !stage.needsFrame;},
 capture(){
  const r=stage.renderer,draw=r.render.bind(r);let viewport;
  r.render=(scene,camera)=>{if(scene===stage.life){const v=r.getViewport({copy(value){return{...value};}});viewport={x:v.x,y:v.y,width:v.z,height:v.w};}return draw(scene,camera);};
  try{stage.render(null,0);}finally{r.render=draw;}
  const canvas=r.domElement,gl=r.getContext();
  return{viewport,width:canvas.clientWidth,height:canvas.clientHeight,sourceAspect:this.sourceAspect,ratio:r.getPixelRatio(),limit:Array.from(gl.getParameter(gl.MAX_VIEWPORT_DIMS)),error:gl.getError(),retaining:stage.diagnostics.quality.replacingView,shot:stage.shot.id};
 }
};`;
const profiles={
 desktop:{engine:chromium,context:{viewport:{width:1680,height:1050},deviceScaleFactor:2}},
 phone:{engine:webkit,context:devices['iPhone 13'],rotate:{width:844,height:390}},
 tablet:{engine:webkit,context:devices['iPad Pro 11'],rotate:{width:1194,height:834}},
};
const reports=[];
for(const name of process.env.MALL_VIEW_PROFILE?[process.env.MALL_VIEW_PROFILE]:Object.keys(profiles)){
 const profile=profiles[name],browser=await profile.engine.launch({headless:true,...(name==='desktop'?{channel:'chrome'}:{})});
 const context=await browser.newContext({...profile.context,serviceWorkers:'block'}),report={name,errors:[],views:[]};
 try{
  await blockPreviewTelemetry(context);
  await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
  await context.route('**/kaubamaja3d/atrium/mall.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:await response.text()+hook});});
  const page=await context.newPage();page.on('pageerror',error=>report.errors.push(error.message));
  await page.goto(origin+'/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
  await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:60000});
  const frame=page.frames().find(frame=>frame.url().includes('/atrium/index.html'));
  await frame.waitForFunction(()=>window.__atrium.productImages.pending===0&&window.__atrium.productImages.applied===window.__atrium.productImages.total);
  await page.locator('.directory-mall').press('Space');
  async function check(label,retaining=true){
   await page.waitForTimeout(120);
   const view=await frame.evaluate(()=>window.__resizeCheck.capture());report.views.push({label,...view});
   await page.locator('.directory-mall').screenshot({path:`${output}/${name}-${label}.png`});
   assert.equal(view.retaining,retaining,`${name} ${label}: expected retained view`);
   const v=view.viewport;assert.ok(v,`${name} ${label}: live layer rendered`);
   assert.ok(v.x<=.5&&v.y<=.5&&v.x+v.width>=view.width-.5&&v.y+v.height>=view.height-.5,`${name} ${label}: uncovered borders ${JSON.stringify(view)}`);
   if(retaining)assert.ok(Math.abs(v.width/v.height-view.sourceAspect)<1e-8,`${name} ${label}: image proportions changed`);
   assert.ok(v.width*view.ratio<=view.limit[0]+1&&v.height*view.ratio<=view.limit[1]+1);
   assert.equal(view.error,0);return view;
  }
  async function settle(){await frame.evaluate(()=>window.__resizeCheck.resume());await frame.waitForFunction(()=>window.__resizeCheck.ready,{},{timeout:20000});}
  const toggle=()=>page.locator('.directory-mall__fullscreen').click({force:true});
  await frame.evaluate(()=>window.__resizeCheck.hold());
  await toggle();await page.locator('.directory-mall[data-fullscreen=true]').waitFor();await check('enter');
  await settle();await check('fullscreen-ready',false);
  if(profile.rotate){
   await frame.evaluate(()=>window.__resizeCheck.hold());await page.setViewportSize(profile.rotate);await check('landscape');await settle();await check('landscape-ready',false);
   await frame.evaluate(()=>window.__resizeCheck.hold());await page.setViewportSize(profile.context.viewport);await check('portrait');await settle();
  }
  await frame.evaluate(()=>window.__resizeCheck.hold(true));
  await toggle();await page.locator('.directory-mall[data-fullscreen=true]').waitFor({state:'detached'});await check('exit-cinema');
  await settle();await check('embedded-ready',false);
  assert.deepEqual(report.errors,[]);report.passed=true;console.log(JSON.stringify({profile:name,passed:true,views:report.views.length}));
 }catch(error){report.failure=error.message;throw error;}
 finally{reports.push(report);await writeFile(output+'/results.json',JSON.stringify(reports,null,2));await context.close();await browser.close();}
}
