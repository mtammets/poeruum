/* global __montageReview */
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const profile=process.env.MONTAGE_PROFILE||'desktop',phase=process.env.MONTAGE_PHASE||'after';
const seconds=Number(process.env.MONTAGE_SECONDS||105),mobile=profile==='phone';
const out=`output/mall-montage/${phase}-${profile}`;await mkdir(out,{recursive:true});
const report={profile,phase,errors:[]};let joined=0,store,product;
const visitorId='web-visit:000000000000000000000001';
const hook=`
const montageMath=await import('./mall-story-shots.js');
const montageEditing=await import('./mall-editing.js');
window.__montageReview={frames:[],cuts:[],specs:{},recording:false,
 catalog(){return layout.shops.filter(s=>s.status==='open'&&s.gallery.length).map(s=>({id:s.id,name:s.name,
  distance:Math.hypot(s.x-layout.entrance.x,s.z-layout.entrance.z),products:s.gallery.map(f=>f.product.id)}));},
 start(){this.frames=[];this.cuts=[];this.started=time;this.recording=true;
  this.stream=stage.renderer.domElement.captureStream(30);this.chunks=[];
  this.mimeType=['video/webm;codecs=vp8','video/mp4'].find(type=>MediaRecorder.isTypeSupported(type));
  this.recorder=new MediaRecorder(this.stream,{mimeType:this.mimeType,videoBitsPerSecond:3500000});
  this.recorder.ondataavailable=e=>{if(e.data.size)this.chunks.push(e.data);};this.recorder.start(1000);},
 async stop(){this.recording=false;await new Promise(resolve=>{this.recorder.onstop=resolve;this.recorder.stop();});this.stream.getTracks().forEach(t=>t.stop());
  const bytes=new Uint8Array(await new Blob(this.chunks).arrayBuffer());let binary='';
  for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(binary);},
 read(){return{frames:this.frames,cuts:this.cuts,specs:this.specs,mimeType:this.mimeType,story:window.__atrium.story,state:window.__atrium.state};}
};
const montageRender=stage.render,montageCommit=stage.commitShot;
stage.commitShot=function(shot){
 const review=__montageReview,actor=simulation.actors.get(film.subjectId),from=stage.shot;
 const age=stage.shotAge??stage.diagnostics.cinema?.age??0;
 const before=actor?montageMath.storyAssessment(stage,from,actor,age):null;
 const after=actor?montageMath.storyAssessment(stage,shot,actor,0):null;
 const accepted=montageCommit(shot);
 if(accepted&&review.recording)review.cuts.push({time:time-review.started,from:from.id,to:shot.id,
  subject:actor?.id,phase:actor?.phase,moving:actor?.moving,beat:shot.bridge?'transition':film.plan?.beat||film.mode,
  continuity:actor?montageMath.storyCut(stage,from,shot,actor,{age}):null,
  before,after,contrast:before&&after?montageEditing.scaleContrast(before,after):null,
  angle:before&&after?montageEditing.angleChange(before,after,actor):null,
  reverses:before&&after?montageEditing.reversesDirection(before,after,actor):null});
 return accepted;
};
stage.render=function(subject,dt){
 const rendered=montageRender(subject,dt),review=__montageReview;
 if(rendered&&review.recording&&dt>0){const s=stage.shot,d=stage.diagnostics,a=simulation.actors.get(film.subjectId);
  review.specs[s.id]??=s;
  review.frames.push({time:time-review.started,id:s.id,cinema:!!s.cinema,bridge:!!s.bridge,age:d.cinema?.age,
   eye:stage.camera.position.toArray(),quaternion:stage.camera.quaternion.toArray(),zoom:stage.camera.zoom,
   replacing:d.quality.replacingView,fps,subject:film.subjectId,mode:film.mode,planned:film.plan?.shot.id,
   actor:a?{x:a.x,z:a.z,phase:a.phase,moving:a.moving}:null});
 }
 return rendered;
};`;

function analyse(data){
 const groups=[];
 for(const f of data.frames){let g=groups.at(-1);if(g?.id!==f.id){g={id:f.id,frames:[]};groups.push(g);}g.frames.push(f);}
 return groups.map((g,index)=>{
  const speeds=[];let frozen=0,longest=0,tail=0;
  for(let i=1;i<g.frames.length;i++){
   const a=g.frames[i-1],b=g.frames[i],dt=b.time-a.time;
   const move=Math.hypot(...b.eye.map((v,k)=>v-a.eye[k]),...b.quaternion.map((v,k)=>v-a.quaternion[k]),b.zoom-a.zoom);
   const speed=move/Math.max(.001,dt);speeds.push(speed);
   frozen=speed<1e-8?frozen+dt:0;longest=Math.max(longest,frozen);tail=frozen;
  }
  const sorted=speeds.toSorted((a,b)=>a-b),first=g.frames[0],last=g.frames.at(-1),spec=data.specs[g.id];
  return{id:g.id,start:first.time,end:last.time,hold:last.time-first.time,authored:spec.duration,
   cinema:first.cinema,bridge:first.bridge,frames:g.frames.length,longestFreeze:longest,tailFreeze:tail,
   medianSpeed:sorted[Math.floor(sorted.length/2)]||0,lastSpeeds:speeds.slice(-6),
   tailSpeedRatio:speeds.slice(-6).reduce((a,b)=>a+b,0)/Math.min(6,speeds.length)/(sorted[Math.floor(sorted.length/2)]||1),
   complete:index<groups.length-1};
 });
}
const browser=await (mobile?webkit.launch():chromium.launch({channel:'chrome',headless:true}));
let page,frame,recording=false;
try{
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:1000},
  deviceScaleFactor:mobile?3:1,...(mobile?{isMobile:true,hasTouch:true}:{}),reducedMotion:'no-preference'});
 await blockPreviewTelemetry(context);
 await context.route('**/api/mall/live',route=>{
  const now=Date.now(),elapsed=(now-joined)/1000,inside=joined&&elapsed>9;
  return route.fulfill({json:{version:1,state:'live',observedAt:new Date(now).toISOString(),hall:joined&&!inside?1:0,
   stores:inside?[{id:store,count:1}]:[],visitors:joined?[{id:visitorId,store_id:inside?store:null,product_id:inside?product:null,
    reading_active:false,entered_at:new Date(joined).toISOString(),activity_at:new Date(joined+(inside?9000:0)).toISOString(),seen_at:new Date(now).toISOString()}]:[]}});
 });
 await context.route('**/kaubamaja3d/atrium/mall.js',async route=>route.fulfill({contentType:'text/javascript',body:await readFile('public/kaubamaja3d/atrium/mall.js','utf8')+hook}));
 page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
 await page.goto('http://127.0.0.1:5177/?preview=kaubamaja&theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
 frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));assert.ok(frame);
 await page.waitForTimeout(10000);
 const shops=await frame.evaluate(()=>__montageReview.catalog()),shop=shops.toSorted((a,b)=>a.distance-b.distance)[0];
 store=shop.id;product=shop.products[0];report.shop=shop.name;
 await frame.evaluate(()=>__montageReview.start());recording=true;joined=Date.now();
 for(let i=0;i<seconds;i+=15){await page.waitForTimeout(Math.min(15,seconds-i)*1000);console.log(JSON.stringify({profile,phase,seconds:Math.min(i+15,seconds)}));}
 const data=await frame.evaluate(()=>__montageReview.read());report.groups=analyse(data);report.cuts=data.cuts;
 report.state=data.state;report.story=data.story;
 await writeFile(out+'/frames.json',JSON.stringify(data));
 const video=await frame.evaluate(()=>__montageReview.stop());recording=false;
 report.video=out+(data.mimeType.includes('mp4')?'/film.mp4':'/film.webm');await writeFile(report.video,Buffer.from(video,'base64'));
 assert.deepEqual(report.errors,[]);
 report.stops=report.groups.filter(g=>g.complete&&g.longestFreeze>.1);
 report.slowdowns=report.groups.filter(g=>g.complete&&g.tailSpeedRatio<.5);
 report.jumpCuts=report.cuts.filter(c=>c.subject&&!['release','transition','tour','place'].includes(c.beat)&&c.continuity?.allowed===false);
 console.log(JSON.stringify({groups:report.groups.map(g=>({id:g.id,hold:g.hold,freeze:g.longestFreeze,tail:g.tailFreeze})),stops:report.stops.length,slowdowns:report.slowdowns.length,jumpCuts:report.jumpCuts.length}));
 if(phase!=='before'){
  assert.equal(report.stops.length,0,'A moving shot must cut before its camera stops');
  assert.equal(report.slowdowns.length,0,'The last frames of a moving shot must not ease down to a stop before the cut');
  assert.equal(report.jumpCuts.length,0,'Visitor cuts must change scale or angle and preserve screen direction');
 }
 report.passed=true;
}catch(error){report.failure=error.message;throw error;}
finally{
 if(recording&&frame){const video=await frame.evaluate(()=>__montageReview.stop()).catch(()=>null);if(video)await writeFile(out+'/film.webm',Buffer.from(video,'base64'));}
 await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();
}
