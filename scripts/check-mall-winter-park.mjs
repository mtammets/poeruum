/* global __parkReview */
import {chromium,webkit,devices} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const profile=process.env.PARK_PROFILE||'desktop',phase=process.env.PARK_PHASE||'after',out=`output/winter-park-20261216/${phase}/${profile}`;
await mkdir(out,{recursive:true});const report={profile,phase,localOnly:true,views:[],errors:[]};
const hook=`window.__parkReview={
 async view(id){manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();const shot=id==='park-arrival'?{id:'review:park-arrival',x:0,height:3,z:14,offset:[20,1.2,21],perspective:true,space:'exterior',fov:58,motion:{zoom:1}}:sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:'+id);await stage.prime(shot);stage.setShot(shot);this.seek(0);return shot;},
 seek(age){stage.render(null,0);if(stage.shot.cinema)stage.__cinema.age=age;stage.render(null,0);doors.setPlayback(false);doors.update(simulation,0,time);stage.render(null,0);},
 state(){return{shot:stage.shot.id,cinema:stage.diagnostics.cinema,quality:stage.diagnostics.quality,landscape:stage.landscape.state,exterior:layout.exterior,glError:stage.renderer.getContext().getError(),staticMeshes:stage.staticRoot.children.length};},
 record(seconds){this.seek(0);const stream=stage.renderer.domElement.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:5000000}),chunks=[];manual=true;paused=false;return new Promise(resolve=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=()=>{paused=true;stream.getTracks().forEach(t=>t.stop());const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}));};recorder.start();setTimeout(()=>recorder.stop(),seconds*1000);});}
};`;
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
try{
 const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1680,height:1180}});
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 for(const file of ['mall.js','mall-renderer.js'])await context.route('**/kaubamaja3d/atrium/'+file,async route=>{let body=await readFile('public/kaubamaja3d/atrium/'+file,'utf8');body=file==='mall.js'?body+hook:body.replace('return{renderer,architecture','return{__cinema:cinema,renderer,architecture');await route.fulfill({contentType:'text/javascript',body});});
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
 await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});await page.addStyleTag({content:'.directory-mall{height:'+(profile==='phone'?600:900)+'px!important;aspect-ratio:auto!important}'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:150000});const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
 const names=phase==='before'?['building','drone-building-close','park-arrival']:profile==='phone'?['building','park-arrival','drone-cafe-west']:['building','drone-building-close','park-arrival','forecourt','drone-cafe-west','drone-east-arc','drone-rear-rise'];
 for(const id of names){const shot=await frame.evaluate(id=>__parkReview.view(id),id),state=await frame.evaluate(()=>__parkReview.state());assert.equal(state.glError,0);assert.ok(state.quality.cache.bytes<=state.quality.cache.budget);await page.locator('.directory-mall').screenshot({path:out+'/'+id+'.png'});const item={id,...state};
  if(phase==='after'&&profile==='desktop'&&process.env.PARK_RECORD==='1'&&['drone-building-close','drone-cafe-west'].includes(id)){const data=await frame.evaluate(seconds=>__parkReview.record(seconds),shot.duration);await writeFile(out+'/'+id+'.webm',Buffer.from(data,'base64'));item.video=id+'.webm';}
  if(shot.cinema){item.motion=[];for(const age of[0,shot.duration/2,shot.duration]){const sample=await frame.evaluate(age=>{__parkReview.seek(age);const s=__parkReview.state();return{age:s.cinema.age,eye:s.cinema.eye,glError:s.glError};},age);assert.ok(Math.abs(sample.age-age)<.04);assert.equal(sample.glError,0);item.motion.push(sample);}assert.ok(Math.hypot(...item.motion[0].eye.map((v,i)=>v-item.motion[2].eye[i]))>.5);}
  report.views.push(item);await writeFile(out+'/verification.json',JSON.stringify(report,null,2));console.log(phase,profile,id);
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
}catch(e){report.failure=e.message;throw e;}finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
