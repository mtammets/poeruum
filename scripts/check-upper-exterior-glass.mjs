/* global __upperGlassReview */
import {chromium,webkit,devices} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const profile=process.env.UPPER_GLASS_PROFILE||'desktop',out=`output/upper-glass-20261216/${profile}`,report={profile,localOnly:true,views:[],errors:[]};
await mkdir(out,{recursive:true});
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
const hook=`window.__upperGlassReview={
 async view(name){
  manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
  const poses={front:[[-27,15,33],[0,8.3,5],53],west:[[-43,12,16],[-26,8.5,2],55],east:[[43,12,16],[26,8.5,2],55],rear:[[22,14,-53],[0,8.5,-29],53],cafe:[[-25,19,-6],[-10,11.5,-16],55],inside:[[-21,7.4,6],[-28,8.3,10.3],62],cutaway:[[20,19,25],[0,5,-8],55]};
  const [eye,aim,fov]=poses[name],shot={id:'upper-glass:'+name,x:aim[0],height:aim[1],z:aim[2],offset:eye.map((v,i)=>v-aim[i]),perspective:true,fov,space:['inside','cutaway'].includes(name)?'interior':'exterior',motion:{zoom:1}};
  await stage.prime(shot);stage.setShot(shot);doors.setPlayback(false);doors.update(simulation,0,time);stage.render(null,0);
  return{glError:stage.renderer.getContext().getError(),roof:doors.roofLed,facade:doors.facade,scene:stage.diagnostics};
 }
};`;
try{
 for(const phase of profile==='desktop'?['before','after']:['after']){
  const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1680,height:1180}});
  if(phase==='before')for(const name of['mall-roof-led.js','mall-cafe-glass-led.js','cafe-glass-led-layout.js']){
   const body=await readFile('output/upper-glass-20261216/before-source/web/'+name,'utf8');await context.route('**/kaubamaja3d/atrium/'+name,r=>r.fulfill({contentType:'text/javascript',body}));
  }
  const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
  await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
  await page.addStyleTag({content:'.directory-mall{height:'+(profile==='phone'?600:900)+'px!important;aspect-ratio:auto!important}'});
  await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
  const views=phase==='before'?['front','west']:profile==='phone'?['front','west','inside']:['front','west','east','rear','cafe','inside','cutaway'];
  for(const name of views){
   const state=await frame.evaluate(name=>__upperGlassReview.view(name),name);assert.equal(state.glError,0);
   if(phase==='after'){
    assert.equal(state.roof.exteriorGlass.visible,!['inside','cutaway'].includes(name));assert.equal(state.roof.exteriorGlass.windows,72);assert.equal(state.roof.exteriorGlass.mainWindows,60);assert.equal(state.roof.cafeGlass.windows,12);
    assert.equal(state.roof.exteriorGlass.reflection,'existing-sky');assert.equal(state.facade.source,'christmas-facade-v6');assert.equal(state.roof.transparent,false);
   }
   await page.locator('.directory-mall').screenshot({path:`${out}/${phase}-${name}.png`});report.views.push({phase,name,...state});console.log(phase+' '+name);
  }
  await context.close();
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
