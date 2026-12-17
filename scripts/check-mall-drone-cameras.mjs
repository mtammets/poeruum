/* global window, __droneReview, __atrium */
import {chromium,webkit,devices} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const profile=process.env.DRONE_PROFILE||'desktop',out=`output/drone-cameras-20261216/${profile}`,report={profile,localOnly:true,views:[],errors:[]};
await mkdir(out,{recursive:true});
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
const hook=`window.__droneReview={
 list(){return sceneryShots(layout,stage.aspect).filter(s=>s.id.startsWith('scenery:drone-')||s.id==='scenery:facade'||s.id==='scenery:building');},
 async view(id){manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();const shot=this.list().find(s=>s.id===id);await stage.prime(shot);stage.setShot(shot);stage.render(null,0);this.seek(0);return shot;},
 seek(age){stage.__cinema.age=age;stage.render(null,0);doors.update(simulation,0,time);stage.render(null,0);},
 state(){return{eye:stage.camera.position.toArray(),cinema:stage.diagnostics.cinema,roof:doors.roofLed,glError:stage.renderer.getContext().getError(),paused,shot:stage.shot.id,manual};},
 play(){manual=true;paused=false;},pause(){paused=true;},
 async automatic(id){manual=true;paused=true;scenery.reset(stage,{forgetSequence:true});const list=sceneryShots(layout,stage.aspect),index=list.findIndex(s=>s.id===id);await stage.prime(list[index]);await stage.prime(hero());stage.setShot(hero());stage.render(null,0);scenery.cursor=index;manual=false;paused=false;directCamera(true);},
 record(seconds){
  this.seek(0);const stream=stage.renderer.domElement.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:5000000}),chunks=[];manual=true;paused=false;
  return new Promise(resolve=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=()=>{paused=true;stream.getTracks().forEach(t=>t.stop());const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}));};recorder.start();setTimeout(()=>recorder.stop(),seconds*1000);});
 }
};`;
try{
 const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1680,height:1180}});
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 for(const file of['mall.js','mall-renderer.js'])await context.route('**/kaubamaja3d/atrium/'+file,async route=>{
  let body=await readFile('public/kaubamaja3d/atrium/'+file,'utf8');body=file==='mall.js'?body+hook:body.replace('return{renderer,architecture','return{__cinema:cinema,renderer,architecture');await route.fulfill({contentType:'text/javascript',body});
 });
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
 await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.addStyleTag({content:'.directory-mall{height:'+(profile==='phone'?600:900)+'px!important;aspect-ratio:auto!important}'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/')),shots=await frame.evaluate(()=>__droneReview.list());
 for(const shot of shots){
  await frame.evaluate(id=>__droneReview.view(id),shot.id);const item={id:shot.id,duration:shot.duration,frames:[],speeds:[]};
  for(const [name,part]of profile==='phone'?[['middle',.5]]:[['start',0],['middle',.5],['end',1]]){
   await frame.evaluate(age=>__droneReview.seek(age),shot.duration*part);const state=await frame.evaluate(()=>__droneReview.state());assert.equal(state.glError,0);assert.ok(state.cinema);
   const filename=shot.id.slice(8)+'-'+name+'.png';await page.locator('.directory-mall').screenshot({path:out+'/'+filename});item.frames.push({name,filename,...state});
  }
  for(const age of[0,shot.duration/2,shot.duration,shot.duration+.25]){
   const [a,b]=await frame.evaluate(age=>{__droneReview.seek(age);const a=__droneReview.state().eye;__droneReview.seek(age+1/30);return[a,__droneReview.state().eye];},age);
   const speed=Math.hypot(...a.map((v,i)=>v-b[i]))*30;assert.ok(speed>.08&&speed<.65,shot.id+' stopped or accelerated at a cut');item.speeds.push(speed);
  }
  if(profile==='desktop'&&shot.id.startsWith('scenery:drone-')&&process.env.DRONE_RECORD!=='0'){
   const video=await frame.evaluate(seconds=>__droneReview.record(seconds),shot.duration);item.video=shot.id.slice(8)+'.webm';await writeFile(out+'/'+item.video,Buffer.from(video,'base64'));
  }
  report.views.push(item);console.log(shot.id);
 }
 const last=shots.at(-1);await frame.evaluate(id=>__droneReview.view(id),last.id);await frame.evaluate(()=>{__droneReview.seek(1);__droneReview.play();});await page.waitForTimeout(500);
 const moving=await frame.evaluate(()=>__droneReview.state().eye);await page.waitForTimeout(500);assert.notDeepEqual(await frame.evaluate(()=>__droneReview.state().eye),moving);report.realTimeMovement=true;
 await frame.evaluate(()=>__droneReview.pause());const held=await frame.evaluate(()=>__droneReview.state().eye);await page.waitForTimeout(350);assert.deepEqual(await frame.evaluate(()=>__droneReview.state().eye),held);report.pause=true;
 await page.emulateMedia({reducedMotion:'reduce'});await frame.waitForFunction(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);await frame.evaluate(()=>__droneReview.play());await page.waitForTimeout(250);
 const reduced=await frame.evaluate(()=>__droneReview.state().eye);await page.waitForTimeout(400);assert.deepEqual(await frame.evaluate(()=>__droneReview.state().eye),reduced);report.reducedMotion=true;
 await page.emulateMedia({reducedMotion:'no-preference'});await frame.waitForFunction(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
 await frame.evaluate(()=>__droneReview.automatic('scenery:drone-cafe-west'));await frame.waitForFunction(()=>__atrium.state.shot==='scenery:drone-cafe-west'&&!__atrium.state.manual,undefined,{timeout:30000});report.automatic=await frame.evaluate(()=>__droneReview.state());assert.ok(report.automatic.cinema);await frame.evaluate(()=>__droneReview.pause());
 assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=error.message;throw error;}finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
