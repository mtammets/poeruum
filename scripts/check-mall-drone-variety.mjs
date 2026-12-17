/* global __varietyReview, __atrium */
import {chromium,webkit,devices} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const profile=process.env.VARIETY_PROFILE||'desktop',out=`output/drone-variety-20261216/${profile}`,report={profile,localOnly:true,views:[],errors:[]};await mkdir(out,{recursive:true});
const names=['drone-east-arc','drone-west-parallel','drone-roof-traverse','drone-rear-rise','drone-atrium-diagonal','drone-escalator-parallel','drone-gallery-cross','led-glide'];
const hook=`window.__varietyReview={
 list(){return sceneryShots(layout,stage.aspect);},
 async view(id){manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();const shot=id==='overview-right'?hero():id==='overview-left'?hero(-1):this.list().find(s=>s.id===id);await stage.prime(shot);stage.setShot(shot);this.seek(0);return shot;},
 seek(age){if(stage.shot.cinema)stage.__cinema.age=age;stage.render(null,0);doors.setPlayback(false);doors.update(simulation,0,time);stage.render(null,0);},
 state(){return{eye:stage.camera.position.toArray(),cinema:stage.diagnostics.cinema,facade:doors.facade,roof:doors.roofLed,glError:stage.renderer.getContext().getError(),paused,shot:stage.shot.id,manual};},
 play(value=true){manual=true;paused=!value;},
 async automatic(id){manual=true;paused=true;scenery.reset(stage,{forgetSequence:true});const list=this.list(),index=list.findIndex(s=>s.id===id);await stage.prime(list[index]);await stage.prime(hero());stage.setShot(hero());stage.render(null,0);scenery.cursor=index;manual=false;paused=false;directCamera(true);},
 record(seconds){
  this.seek(0);const stream=stage.renderer.domElement.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:5000000}),chunks=[];manual=true;paused=false;
  return new Promise(resolve=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=()=>{paused=true;stream.getTracks().forEach(t=>t.stop());const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}));};recorder.start();setTimeout(()=>recorder.stop(),seconds*1000);});
 }
};`;
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
try{
 const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1680,height:1180}});
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 for(const file of ['mall.js','mall-renderer.js'])await context.route('**/kaubamaja3d/atrium/'+file,async route=>{
  let body=await readFile('public/kaubamaja3d/atrium/'+file,'utf8');body=file==='mall.js'?body+hook:body.replace('return{renderer,architecture','return{__cinema:cinema,renderer,architecture');await route.fulfill({contentType:'text/javascript',body});
 });
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
 await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});await page.addStyleTag({content:'.directory-mall{height:'+(profile==='phone'?600:900)+'px!important;aspect-ratio:auto!important}'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
 const tour=await frame.evaluate(()=>__varietyReview.list());report.tour={count:tour.length,seconds:tour.reduce((sum,s)=>sum+s.duration,0),rare:tour.filter(s=>s.rare).map(s=>s.id),shops:tour.filter(s=>s.storeId).length};assert.equal(report.tour.rare.length,1);
 for(const id of ['overview-right','overview-left']){await frame.evaluate(id=>__varietyReview.view(id),id);const state=await frame.evaluate(()=>__varietyReview.state());assert.equal(state.facade.visible,false);assert.equal(state.glError,0);await page.locator('.directory-mall').screenshot({path:`${out}/${id}.png`});report.views.push({id,...state});console.log(id);}
 for(const name of names){
  const shot=await frame.evaluate(id=>__varietyReview.view(id),'scenery:'+name),item={id:shot.id,duration:shot.duration,frames:[],speeds:[]};
  for(const [part,amount]of profile==='phone'?[['middle',.5]]:[['start',0],['middle',.5],['end',1]]){
   await frame.evaluate(age=>__varietyReview.seek(age),shot.duration*amount);const state=await frame.evaluate(()=>__varietyReview.state());assert.equal(state.glError,0);assert.ok(state.cinema);
   if(name==='led-glide')assert.equal(state.facade.visible,true);if(shot.cinema.kind==='indoor-flight')assert.equal(state.facade.visible,false);
   const filename=name+'-'+part+'.png';await page.locator('.directory-mall').screenshot({path:out+'/'+filename});item.frames.push({part,filename,...state});
  }
  for(const age of[0,shot.duration/2,shot.duration,shot.duration+.25]){
   const [a,b]=await frame.evaluate(age=>{__varietyReview.seek(age);const a=__varietyReview.state().eye;__varietyReview.seek(age+1/30);return[a,__varietyReview.state().eye];},age),speed=Math.hypot(...a.map((v,i)=>v-b[i]))*30;assert.ok(speed>.08&&speed<.65);item.speeds.push(speed);
  }
  if(profile==='desktop'&&process.env.VARIETY_RECORD!=='0'){const movie=await frame.evaluate(seconds=>__varietyReview.record(seconds),shot.duration);item.video=name+'.webm';await writeFile(out+'/'+item.video,Buffer.from(movie,'base64'));}
  report.views.push(item);console.log(name);
 }
 await frame.evaluate(()=>__varietyReview.view('scenery:drone-atrium-diagonal'));await frame.evaluate(()=>__varietyReview.play());await page.waitForTimeout(300);const moving=await frame.evaluate(()=>__varietyReview.state().eye);await page.waitForTimeout(500);assert.notDeepEqual(await frame.evaluate(()=>__varietyReview.state().eye),moving);report.realTimeMovement=true;
 await frame.evaluate(()=>__varietyReview.play(false));const held=await frame.evaluate(()=>__varietyReview.state().eye);await page.waitForTimeout(350);assert.deepEqual(await frame.evaluate(()=>__varietyReview.state().eye),held);report.pause=true;
 await page.emulateMedia({reducedMotion:'reduce'});await frame.evaluate(()=>__varietyReview.play());await page.waitForTimeout(250);const reduced=await frame.evaluate(()=>__varietyReview.state().eye);await page.waitForTimeout(350);assert.deepEqual(await frame.evaluate(()=>__varietyReview.state().eye),reduced);report.reducedMotion=true;
 await page.emulateMedia({reducedMotion:'no-preference'});await frame.evaluate(()=>__varietyReview.automatic('scenery:drone-atrium-diagonal'));await frame.waitForFunction(()=>__atrium.state.shot==='scenery:drone-atrium-diagonal'&&!__atrium.state.manual,null,{timeout:30000});report.automatic=await frame.evaluate(()=>__varietyReview.state());assert.ok(report.automatic.cinema);await frame.evaluate(()=>__varietyReview.play(false));
 assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=error.message;throw error;}finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
