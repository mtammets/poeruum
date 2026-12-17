/* global __motionCutReview */
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const out='output/motion-cuts-20261216',report={errors:[]};await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
let frame;
const hook=`
window.__motionCutReview={
  frames:[],recording:false,blocked:null,
  list(){return sceneryShots(layout,stage.aspect);},
  async start(block=false){
    this.recording=false;manual=true;paused=true;scenery.reset(stage,{forgetSequence:true});stage.cancelPreload();
    const shots=this.list();await stage.prime(shots[4]);await stage.prime(hero());
    stage.setShot(hero());stage.render(null,0);this.frames=[];this.blocked=block?shots[5].id:null;
    scenery.cursor=4;manual=false;paused=false;this.recording=true;directCamera(true);
    return shots.slice(4,8).map(s=>s.id);
  },
  state(){return{...__atrium.state,eye:stage.camera.position.toArray()};},
  pause(){this.recording=false;manual=true;paused=true;},
};
const motionCommit=stage.commitShot,motionHas=stage.hasShot,motionRender=stage.render;
stage.commitShot=shot=>shot.id===__motionCutReview.blocked?false:motionCommit(shot);
stage.hasShot=shot=>shot.id===__motionCutReview.blocked?false:motionHas(shot);
stage.render=function(subject,dt){
  const result=motionRender(subject,dt),review=__motionCutReview;
  if(result&&review.recording&&dt>0){const s=stage.shot,c=stage.diagnostics.cinema;
    review.frames.push({id:s.id,bridge:!!s.bridge,cinema:!!s.cinema,time,age:c?.age,duration:s.duration,
      eye:stage.camera.position.toArray(),aim:c?.aim,zoom:stage.diagnostics.framing.zoom});
    if(review.frames.length>4000)review.frames.shift();
  }
  return result;
};`;

function assess(frames){
  const groups=[];for(const f of frames){let g=groups.at(-1);if(g?.id!==f.id){g={id:f.id,bridge:f.bridge,cinema:f.cinema,frames:[]};groups.push(g);}g.frames.push(f);}
  return groups.map((g,index)=>{
    const samples=g.frames,velocities=[];
    for(let i=1;i<samples.length;i++){
      const a=samples[i-1],b=samples[i],dt=b.time-a.time;if(dt<=0)continue;
      const distance=g.cinema?Math.hypot(...b.eye.map((v,k)=>v-a.eye[k]),...b.aim.map((v,k)=>v-a.aim[k])):Math.abs(b.zoom-a.zoom);
      velocities.push(distance/dt);
    }
    if(samples.length>=6){
      const sorted=velocities.toSorted((a,b)=>a-b),median=sorted[Math.floor(sorted.length/2)];
      assert.ok(median>1e-5,g.id+' must move');
      assert.ok(Math.min(...velocities.slice(0,5))>median*.9,g.id+' must enter already moving');
      if(index<groups.length-1)assert.ok(Math.min(...velocities.slice(-5))>median*.9,g.id+' must leave while moving');
      assert.ok(Math.min(...velocities)>median*.85,g.id+' must never wait motionless for the next shot');
      return{id:g.id,bridge:g.bridge,cinema:g.cinema,frames:samples.length,firstAge:samples[0].age,lastAge:samples.at(-1).age,
        duration:samples[0].duration,minSpeed:sorted[0],medianSpeed:median,lastSpeed:velocities.at(-1)};
    }
    return{id:g.id,frames:samples.length};
  });
}

try{
  const context=await browser.newContext({viewport:{width:1600,height:1000}});
  await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
  for(const file of['mall.js','mall-renderer.js'])await context.route('**/kaubamaja3d/atrium/'+file,async route=>{
    let body=await readFile('public/kaubamaja3d/atrium/'+file,'utf8');
    body=file==='mall.js'?body+hook:body.replace('return{renderer,architecture','return{__cinema:cinema,renderer,architecture');
    await route.fulfill({contentType:'text/javascript',body});
  });
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
  await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
  frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
  const expected=await frame.evaluate(()=>__motionCutReview.start());
  await frame.waitForFunction(id=>__motionCutReview.frames.filter(f=>f.id===id).length>=8,expected[3],{timeout:90000});
  await frame.evaluate(()=>__motionCutReview.pause());const normal=await frame.evaluate(()=>__motionCutReview.frames);
  await writeFile(out+'/normal-frames.json',JSON.stringify(normal));report.normal=assess(normal);
  assert.deepEqual(report.normal.filter(g=>!g.bridge).map(g=>g.id),expected);
  console.log(JSON.stringify({normal:report.normal}));

  const held=await frame.evaluate(()=>__motionCutReview.state());await page.waitForTimeout(500);
  assert.deepEqual((await frame.evaluate(()=>__motionCutReview.state())).eye,held.eye);report.pause=true;
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(200);
  const reduced=await frame.evaluate(()=>__motionCutReview.state());await page.waitForTimeout(500);
  assert.deepEqual((await frame.evaluate(()=>__motionCutReview.state())).eye,reduced.eye);report.reducedMotion=true;
  await page.emulateMedia({reducedMotion:'no-preference'});

  await frame.evaluate(()=>__motionCutReview.start(true));
  await frame.waitForFunction(()=>__motionCutReview.frames.some(f=>f.bridge),undefined,{timeout:45000});
  await page.waitForTimeout(500);await frame.evaluate(()=>{__motionCutReview.blocked=null;});
  await frame.waitForFunction(id=>__motionCutReview.frames.filter(f=>f.id===id).length>=8,expected[1],{timeout:45000});
  await frame.evaluate(()=>__motionCutReview.pause());const delayed=await frame.evaluate(()=>__motionCutReview.frames);
  await writeFile(out+'/delayed-frames.json',JSON.stringify(delayed));report.delayed=assess(delayed);
  assert.ok(report.delayed.some(g=>g.bridge));assert.equal(report.delayed.at(-1).id,expected[1]);
  await page.locator('.directory-mall').screenshot({path:out+'/local-cut.png'});
  assert.deepEqual(report.errors,[]);report.passed=true;console.log(JSON.stringify({delayed:report.delayed,passed:true}));
}catch(error){report.failure=error.message;if(frame)report.failureState=await frame.evaluate(()=>({state:__motionCutReview.state(),blocked:__motionCutReview.blocked,frames:__motionCutReview.frames.slice(-3)})).catch(()=>null);throw error;}
finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
