/* global window, __holidayReview, __atrium, __holidayVideo, __holidayFrames, __holidayCallback */
import {chromium} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const out='output/facade-holiday-20261216',origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177',posterOnly=process.argv.includes('--poster');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true}),report={errors:[],posterOnly,views:[]};
const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
let facade=(await readFile('public/kaubamaja3d/atrium/mall-facade-screen.js','utf8')).replace('video.muted=true;','window.__holidayVideo=video;video.muted=true;');
if(posterOnly)facade=facade.replace("matchMedia('(prefers-reduced-motion: reduce)')",'{matches:true,addEventListener(){},removeEventListener(){}}');
const hook=`window.__holidayReview={async view(inside=false){manual=true;scenery.reset(stage);stage.cancelPreload();const shot=inside?{id:'review:holiday:inside',x:0,z:10.6,height:8.6,offset:[-7,0,-18],perspective:true,fov:48,motion:{zoom:1}}:sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:facade');await stage.prime(shot);stage.setShot(shot);return shot.id;},pause(value){paused=value;},read(){return{facade:__atrium.facade,state:__atrium.state,count:stage.life.children.filter(m=>m.name==='Transparent facade LED').length,glError:stage.renderer.getContext().getError()};}};`;
try{
  const context=await browser.newContext({viewport:{width:1680,height:1050},reducedMotion:'no-preference'});
  await context.routeWebSocket('**',socket=>socket.close());
  await context.route('**/rest/v1/rpc/get_directory_presentation',r=>r.fulfill({json:{view:'3d',revision:0}}));
  await context.route('**/functions/v1/**',r=>r.fulfill({json:{ok:true}}));
  await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
  await context.route('**/api/mall/radio',r=>r.fulfill({json:{version:1,state:'unavailable',observedAt:null,serverNow:new Date().toISOString()}}));
  await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
  await context.route('**/kaubamaja3d/atrium/mall-facade-screen.js',r=>r.fulfill({contentType:'text/javascript',body:facade}));
  if(posterOnly){const image=await readFile(out+'/greeting-8.png');await context.route('**/media/christmas-facade-*.png',r=>r.fulfill({contentType:'image/png',body:image}));}
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))report.errors.push(m.text());});
  await page.goto(origin+'/?theme=default&mall=3d');await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
  const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));await frame.waitForFunction(()=>window.__holidayReview);
  async function view(name,inside=false){const id=await frame.evaluate(inside=>__holidayReview.view(inside),inside);await frame.waitForFunction(id=>__atrium.state.shot===id&&!__atrium.state.preparingShot&&!__atrium.state.quality?.replacingView,id,{timeout:60000});await page.waitForTimeout(500);await page.locator('.directory-mall').screenshot({path:`${out}/${posterOnly?'poster':'film'}-${name}.png`});report.views.push({name,...await frame.evaluate(()=>__holidayReview.read())});}
  await view('facade');
  if(!posterOnly){
    await frame.waitForFunction(()=>__atrium.facade.ready&&__atrium.facade.playing,null,{timeout:30000});
    assert.equal(await frame.evaluate(()=>__atrium.facade.source),'christmas-facade-v6');
    await frame.evaluate(()=>{__holidayVideo.currentTime=57;});await frame.waitForFunction(()=>__holidayVideo.currentTime>57.3);await view('greeting');
    await frame.evaluate(()=>{window.__holidayFrames=[];function tick(now,meta){__holidayFrames.push({wall:now,media:meta.mediaTime});window.__holidayCallback=__holidayVideo.requestVideoFrameCallback(tick);}window.__holidayCallback=__holidayVideo.requestVideoFrameCallback(tick);});
    const before=await frame.evaluate(()=>__holidayReview.read());await page.waitForTimeout(6000);const after=await frame.evaluate(()=>__holidayReview.read());
    const frames=await frame.evaluate(()=>{__holidayVideo.cancelVideoFrameCallback(__holidayCallback);return __holidayFrames;});
    const gaps=frames.slice(1).map((f,i)=>f.media-frames[i].media).sort((a,b)=>a-b),delivery={fps:(frames.length-1)*1000/(frames.at(-1).wall-frames[0].wall),p95MediaGap:gaps[Math.floor(gaps.length*.95)],maxMediaGap:gaps.at(-1)};
    report.motion={before:before.facade,after:after.facade,delivery};assert.ok(after.facade.time>before.facade.time+5);assert.ok(delivery.fps>=28);assert.ok(delivery.p95MediaGap<.067);assert.equal(before.state.bakeCount,after.state.bakeCount);assert.equal(after.count,1);assert.equal(after.glError,0);
    await frame.evaluate(()=>__holidayReview.pause(true));await page.waitForTimeout(300);const frozen=await frame.evaluate(()=>__atrium.facade.time);await page.waitForTimeout(700);assert.ok(Math.abs((await frame.evaluate(()=>__atrium.facade.time))-frozen)<.05);
    await frame.evaluate(()=>__holidayReview.pause(false));
    await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(500);assert.equal(await frame.evaluate(()=>__atrium.facade.playing),false);await view('reduced');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await view('inside',true);assert.equal(await frame.evaluate(()=>__atrium.facade.playing),false);
  }
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(1000);
  if(!posterOnly){await frame.evaluate(()=>{__holidayVideo.currentTime=59;});}
  await view('mobile');assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(`${out}/${posterOnly?'poster':'film'}-verification.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify({passed:report.passed,posterOnly,errors:report.errors}));
