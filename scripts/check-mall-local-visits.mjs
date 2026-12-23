/* global __visitReview */
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createMallLiveService} from '../shared/mall-live-server.mjs';

const out='output/mall-local-visits-20261216',playbackOnly=process.env.VISITS_CHECK==='playback';await mkdir(out,{recursive:true});
const report={localOnly:true,errors:[],steps:[]};let stores=[],visitor=null;
const service=createMallLiveService({localVisits:true,readScene:async()=>{
 const now=new Date().toISOString();
 return{server_time:now,stores,events:[],visitors:visitor?[{...visitor,seen_at:now}]:[]};
}});
const hook=`
window.__visitReview={
 playback(){const before={last,nextFrame};window.dispatchEvent(new MessageEvent('message',{source:window.parent,origin:location.origin,
  data:{type:'mall:playback',active:hostActive,paused}}));return{before,after:{last,nextFrame}};},
 tour(){manual=false;scenery.reset(stage,{forgetSequence:true});directCamera(true);},
 read(){return{camera:{id:stage.shot.id,role:stage.shot.role,cinema:!!stage.shot.cinema,subject:cameraMode==='story'?film.subjectId:editor.subjectId},
  people:simulation.people.map(a=>({id:a.id,phase:a.phase,store:a.intent.storeId,product:a.intent.product,
   focus:a.focusProduct?.product.id,inside:a.inside,x:a.x,z:a.z,moving:a.moving})),queued:simulation.waiting.size,
  live:livePopulation.live,manual,editing:cameraMode==='story'?film.state:editor.state};},
 catalog(){return layout.shops.filter(s=>s.status==='open').map(s=>({id:s.id,name:s.name,status:s.status,
  distance:Math.hypot(s.x-layout.entrance.x,s.z-layout.entrance.z),products:s.gallery.map(f=>({id:f.product.id,name:f.product.name}))}));}
};`;
const browser=await chromium.launch({channel:'chrome',headless:true});let page,frame;
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
 await context.route('**/api/mall/live',async route=>route.fulfill({json:await service.get(),headers:{'Cache-Control':'private, no-store'}}));
 await context.route('**/kaubamaja3d/atrium/mall.js',async route=>route.fulfill({contentType:'text/javascript',body:await readFile('public/kaubamaja3d/atrium/mall.js','utf8')+hook}));
 page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
 await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
 frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
 report.playback=await frame.evaluate(()=>__visitReview.playback());
 assert.deepEqual(report.playback.after,report.playback.before,'Repeated unchanged playback messages must not restart the frame clock');
 if(!playbackOnly){
 stores=await frame.evaluate(()=>__visitReview.catalog());
 const shop=stores.filter(s=>s.products.length>=2).sort((a,b)=>a.distance-b.distance)[0];assert.ok(shop);
 await page.locator('.directory-mall__fullscreen').click();
 await page.locator('.directory-mall[data-fullscreen=true]').waitFor();
 await frame.evaluate(()=>__visitReview.tour());
 await frame.waitForFunction(()=>__visitReview.read().camera.cinema,null,{timeout:35000});
 report.scenicStart=await frame.evaluate(()=>__visitReview.read());
 const joined=Date.now(),stamp=new Date(joined).toISOString();
 visitor={id:'fixture-private-mobile-visitor',active:true,store_id:null,product_id:null,
  entered_at:stamp,activity_at:stamp,device_type:'mobile'};
 await frame.waitForFunction(()=>{const s=__visitReview.read();return s.people.length===1&&s.camera.subject===s.people[0].id&&s.camera.role==='entry-outside';},null,{timeout:10000});
 const arrival=await frame.evaluate(()=>__visitReview.read());report.arrivalMs=Date.now()-joined;
 assert.ok(report.arrivalMs<7000,'An arriving visitor takes over the scenic camera promptly');
 const actor=arrival.people[0].id;report.steps.push({name:'arrival',ms:report.arrivalMs,state:arrival});
 console.log(JSON.stringify({step:'arrival',ms:report.arrivalMs,camera:arrival.camera}));
 for(const product of shop.products.slice(0,2)){
  const began=Date.now();Object.assign(visitor,{store_id:shop.id,product_id:product.id,activity_at:new Date().toISOString()});
  await frame.waitForFunction(product=>__visitReview.read().people.some(a=>a.product===product),product.id,{timeout:7000});
  const receivedMs=Date.now()-began;
  await frame.waitForFunction(({actor,product})=>{const s=__visitReview.read(),a=s.people.find(a=>a.id===actor);return a?.phase==='in_store'&&a.focus===product;},{actor,product:product.id},{timeout:100000});
  const walkedMs=Date.now()-began;
  await frame.waitForFunction(({actor,product})=>{const c=__visitReview.read().camera;return c.subject===actor&&c.role==='product'&&c.id.includes(':'+product+':');},{actor,product:product.id},{timeout:45000});
  const state=await frame.evaluate(()=>__visitReview.read());
  assert.equal(state.people.length,1);assert.equal(state.people[0].id,actor);assert.equal(state.manual,false);
  report.steps.push({name:'product',product:product.id,receivedMs,walkedMs,cameraMs:Date.now()-began,state});
  console.log(JSON.stringify({step:'product',product:product.id,receivedMs,walkedMs,cameraMs:Date.now()-began}));
 }
 await page.locator('.directory-mall').screenshot({path:out+'/product.png'});
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=error.message;if(frame)report.lastState=await frame.evaluate(()=>__visitReview.read()).catch(()=>null);throw error;}
finally{await writeFile(out+(playbackOnly?'/playback-verification.json':'/verification.json'),JSON.stringify(report,null,2));await browser.close();}
