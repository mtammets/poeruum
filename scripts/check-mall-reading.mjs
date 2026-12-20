/* global window, __readingReview */
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const out='output/mall-reading',origin=process.env.MALL_REVIEW_URL||'http://kaubamaja.localhost:5177';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true}),report={errors:[],views:[]};
try{
  const context=await browser.newContext({viewport:{width:1440,height:1050}});
  await blockPreviewTelemetry(context);
  const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
  const hook=`
  const {cafeReadingPose}=await import('./mall-cafe-reading.js');
  window.addEventListener('message',e=>{if(e.data?.type==='mall:playback'&&externalTest)e.stopImmediatePropagation();},true);
  let reviewReading=true,reviewShop=null;
  function reviewFeed(){const at=new Date().toISOString();simulation.observe({server_time:at,stores:layout.shops,events:[],visitors:[{id:'review-reader',active:true,reading_active:reviewReading,store_id:reviewShop,entered_at:at,activity_at:at,seen_at:at}]});}
  function reviewStep(){time+=1/30;reviewFeed();advanceWorld(1/30);}
  function until(check){for(let i=0;i<18000&&!check();i++)reviewStep();if(!check())throw new Error('Reader did not reach phase: '+JSON.stringify(simulation.people.map(a=>({phase:a.phase,x:a.x,z:a.z,visit:a.cafeVisit}))));}
  window.__readingReview={async view(name){
    externalTest=true;paused=true;manual=true;simulation.canAppear=()=>true;simulation.canRetire=()=>true;
    houseStaff.coffee.nextAt=10000;scenery.reset(stage);stage.cancelPreload();
    reviewFeed();
    if(name==='brew')until(()=>houseStaff.orders.phase==='brew');
    if(name==='handoff')until(()=>houseStaff.orders.phase==='offer');
    if(name==='carrying')until(()=>simulation.people[0]?.cafeVisit?.mode==='clear_counter');
    if(['reading','page','sip'].includes(name))until(()=>simulation.people[0]?.phase==='cafe_seated');
    const a=simulation.actors.get('review-reader');
    if(name==='rising'){reviewReading=false;reviewShop=layout.shops.find(s=>s.status==='open').id;reviewFeed();}
    const seconds={brew:1.2,handoff:1.3,carrying:.6,reading:2,rising:.6}[name]||0;
    for(let i=0;i<seconds*30;i++)reviewStep();
    if(name==='page')until(()=>time-a.leisureAt>=4.7);
    if(name==='sip')until(()=>time-a.leisureAt>=10.2);
    const seat=a.cafeVisit?.seat,angle=seat?.angle||0;
    const order=['brew','handoff','carrying'].includes(name),aim=order?[-11.3,7.55,-17.7]:[seat.hip.x,7.55,seat.hip.z];
    const offset=order?[3.5,1.5,4.1]:[Math.sin(angle)*4.5+Math.cos(angle)*2.8,1.2,Math.cos(angle)*4.5-Math.sin(angle)*2.8];
    const shot={id:'review:reading:'+name,x:aim[0],height:aim[1],z:aim[2],offset,perspective:true,fov:order?48:46,space:'interior',motion:{zoom:1}};
    await stage.prime(shot);stage.setShot(shot);this.render();
    return{phase:a.phase,leisure:a.leisure,service:houseStaff.orders.phase,pose:cafeReadingPose(a,time),time,reader:a.id};
  },render(){doors.update(simulation,0,time);people.draw([...simulation.people,layout.info.attendant,...houseStaff.actors],time);stage.render(null,0);},
  finish(){until(()=>simulation.people[0]?.phase==='in_store');return{reader:simulation.people[0].id,people:simulation.people.length,shop:simulation.people[0].targetShop.id,glError:stage.renderer.getContext().getError()};}};`;
  await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
  await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
  await context.route('**/api/mall/radio',r=>r.fulfill({json:{version:1,state:'unavailable'}}));
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto(origin+'/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
  await page.addStyleTag({content:'.directory-mall{height:850px!important;aspect-ratio:auto!important}'});
  await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:90000});
  const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
  for(const name of['brew','handoff','carrying','reading','page','sip','rising']){
    const state=await frame.evaluate(name=>__readingReview.view(name),name);
    report.views.push({name,...state});console.log(name+': '+state.phase);
    try{await frame.waitForFunction(name=>window.__atrium.state.shot==='review:reading:'+name&&!window.__atrium.state.preparingShot&&!window.__atrium.state.quality?.replacingView,name,{timeout:15000});}
    catch(error){report.state=await frame.evaluate(()=>window.__atrium.state);await page.locator('.directory-mall').screenshot({path:out+'/failed.png'});throw error;}
    await frame.evaluate(()=>__readingReview.render());await page.waitForTimeout(100);
    await page.locator('.directory-mall').screenshot({path:out+'/'+name+'.png'});
  }
  report.finished=await frame.evaluate(()=>__readingReview.finish());
  assert.equal(report.finished.reader,'review-reader');assert.equal(report.finished.people,1);assert.equal(report.finished.glError,0);
  assert.deepEqual(report.errors,[]);
}finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
