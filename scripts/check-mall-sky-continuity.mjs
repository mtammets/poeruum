/* global __skyReview */
import {chromium,webkit,devices} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const profile=process.env.SKY_PROFILE||'desktop',phase=process.env.SKY_PHASE||'after',scope=process.env.SKY_SCOPE||'interior';
const out=`output/sky-continuity-20261216/${phase}/${profile}/${scope}`;
await mkdir(out,{recursive:true});
const report={profile,phase,errors:[],localOnly:true,samples:[]};
const hook=`
window.__skyReview={stage,watch:false,frozen:false,samples:[],dark:null,bright:null,low:Infinity,high:0,
 async view(id){manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();const shot=id==='roof-up'?{id:'review:roof-up',x:0,z:-9,height:10.8,offset:[7,-3.6,15],perspective:true,fov:66,motion:{zoom:1}}:id==='overview'?hero():sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:'+id);await stage.prime(shot);stage.setShot(shot);stage.render(null,0);doors.update(simulation,0,time);stage.render(null,0);paused=false;return shot;},
 rest(start=false,seconds=0){paused=true;doors.setPlayback(false);ledRest.setPlayback(true);if(start){doors.setCeiling('sunset');ledRest.completeCycle();}for(let t=0;t<seconds;t+=.1){ledRest.update(Math.min(.1,seconds-t),{interior:true});doors.update(simulation,0,time);}doors.update(simulation,0,time);stage.render(null,0);return{rest:ledRest.state,ceiling:doors.ceiling,weather:stage.weather.state};},
 preload(id){const shot=id==='overview'?hero(-1):sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:'+id);stage.preload(shot,true);return shot.id;},
 read(){return{samples:this.samples,low:this.low,high:this.high,shot:stage.shot.id,diagnostics:stage.diagnostics};}
};
const skyRender=stage.render;
stage.render=function(subject,dt){
 if(__skyReview.frozen)stage.__cinema.age=0;
 const result=skyRender.call(this,subject,__skyReview.frozen?0:dt);
 if(result&&__skyReview.watch){
  const gl=stage.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,data=new Uint8Array(4*5*5),colors=[];
  for(const x of[.12,.28,.44,.60,.76,.9]){gl.readPixels(Math.floor(w*x),Math.floor(h*.93),5,5,gl.RGBA,gl.UNSIGNED_BYTE,data);const color=[0,0,0];for(let i=0;i<data.length;i+=4)for(let k=0;k<3;k++)color[k]+=data[i+k]/25;colors.push(color);}
  const mean=colors.reduce((sum,c)=>sum+c.reduce((a,b)=>a+b)/3,0)/colors.length;
  const s={mean,colors,shot:stage.shot.id,bakeCount:stage.diagnostics.bakeCount,preparing:stage.diagnostics.prefetchingShot,sky:stage.architecture.background?.uuid,glError:gl.getError(),time:performance.now()};
  __skyReview.samples.push(s);
  if(mean<__skyReview.low){__skyReview.low=mean;__skyReview.dark=stage.renderer.domElement.toDataURL();}
  if(mean>__skyReview.high){__skyReview.high=mean;__skyReview.bright=stage.renderer.domElement.toDataURL();}
 }
 return result;
};`;
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
try{
 const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1680,height:1100},deviceScaleFactor:2});
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 await context.route('**/kaubamaja3d/atrium/mall.js',async r=>r.fulfill({contentType:'text/javascript',body:await readFile('public/kaubamaja3d/atrium/mall.js','utf8')+hook}));
 await context.route('**/kaubamaja3d/atrium/mall-renderer.js',async r=>r.fulfill({contentType:'text/javascript',body:(await readFile('public/kaubamaja3d/atrium/mall-renderer.js','utf8')).replace('return{renderer,architecture','return{__cinema:cinema,renderer,architecture')}));
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
 await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.addStyleTag({content:'.directory-mall{height:850px!important;aspect-ratio:auto!important}'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:150000});const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
 if(scope==='interior'){
  await frame.evaluate(()=>__skyReview.view('roof-up'));
  for(const [name,start,seconds]of[['playing',true,0],['fading',false,1.5],['quiet',false,1.6],['returning',false,30],['returned',false,1.5]]){
   const state=await frame.evaluate(({start,seconds})=>__skyReview.rest(start,seconds),{start,seconds});
   await page.locator('.directory-mall').screenshot({path:out+'/'+name+'.png'});report.samples.push({name,...state});console.log(profile,name,state.rest.phase,state.rest.level);
   if(name==='quiet'){assert.equal(state.rest.phase,'quiet');assert.equal(state.rest.level,0);assert.equal(state.ceiling.visible,false);}
   if(name==='returned'){assert.equal(state.rest.phase,'playing');assert.equal(state.rest.level,1);}
  }
  await frame.evaluate(()=>__skyReview.view('roof-detail'));
  await frame.evaluate(()=>__skyReview.rest(false,0));
  await page.locator('.directory-mall').screenshot({path:out+'/cafe-glass.png'});
 }else{
 await frame.evaluate(()=>__skyReview.view('building'));
 await frame.evaluate(()=>{__skyReview.frozen=true;__skyReview.watch=true;});
 for(const id of['drone-building-close','drone-cafe-west','drone-east-arc','drone-roof-traverse','overview']){
  await frame.evaluate(id=>__skyReview.preload(id),id);await page.waitForTimeout(9000);console.log(profile,id);
 }
 report.observation=await frame.evaluate(()=>{__skyReview.watch=false;return __skyReview.read();});
 for(const name of['dark','bright']){const data=await frame.evaluate(name=>__skyReview[name],name);if(data)await writeFile(out+'/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));}
 console.log(JSON.stringify({profile,frames:report.observation.samples.length,low:report.observation.low,high:report.observation.high,errors:report.errors}));
 assert.ok(report.observation.low>40);
 assert.ok(report.observation.high-report.observation.low<1,'fixed-camera sky changed during background preparation');
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=error.message;throw error;}finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
