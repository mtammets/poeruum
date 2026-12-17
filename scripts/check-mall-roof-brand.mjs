/* global __roofBrand */
import {chromium,webkit,devices} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const profile=process.env.ROOF_BRAND_PROFILE||'desktop',out=`${process.env.ROOF_BRAND_OUTPUT||'output/roof-surface-20261216'}/${profile}`;
await mkdir(out,{recursive:true});
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})}),report={profile,localOnly:true,views:[],errors:[]};
try{
 const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1680,height:1180}});
 const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
 const hook=`window.__roofBrand={
  async view(name,enabled=true){
   manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();doors.setRoofLed(enabled);
   const poses={front:[[-38,32,55],[0,6,-10],51],high:[[0,64,32],[0,8,-12],55],rear:[[30,30,-55],[0,8,-12],55],cafe:[[-25,19,-6],[-10,11.5,-16],55],inside:[[-8,8.5,-12],[-12,10.5,-18],65],low:[[-6,4,36],[0,8,2],55],cutaway:[[20,19,25],[0,5,-8],55]};
   const [eye,aim,fov]=poses[name],shot={id:'roof-brand:'+name,x:aim[0],height:aim[1],z:aim[2],offset:eye.map((v,i)=>v-aim[i]),perspective:true,fov,space:['inside','cutaway'].includes(name)?'interior':'exterior',motion:{zoom:1}};
   await stage.prime(shot);stage.setShot(shot);doors.update(simulation,0,time);stage.render(null,0);
   return{glError:stage.renderer.getContext().getError(),roof:doors.roofLed,ceiling:doors.ceiling,panorama:doors.panorama,scene:stage.diagnostics};
  },layout(){return layout;}
 };`;
 await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
 await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.addStyleTag({content:'.directory-mall{height:'+(profile==='phone'?600:900)+'px!important;aspect-ratio:auto!important}'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
 await writeFile(out+'/layout.json',JSON.stringify(await frame.evaluate(()=>__roofBrand.layout()),null,2));
 const views=process.env.ROOF_BRAND_VIEWS?.split(',')||(profile==='phone'?['front','high','cafe','inside']:['front','high','rear','cafe','inside','low','cutaway']);
 for(const name of views){
  if(name==='front'){await frame.evaluate(()=>__roofBrand.view('front',false));await page.locator('.directory-mall').screenshot({path:out+'/front-off.png'});}
  const state=await frame.evaluate(name=>__roofBrand.view(name),name);assert.equal(state.glError,0);
  assert.equal(state.roof.visible,!['inside','low','cutaway'].includes(name));assert.equal(state.roof.drawCalls,Number(state.roof.visible));assert.equal(state.roof.videoDecoders,0);
  assert.equal(state.roof.transparent,false);assert.equal(state.roof.surface,'satin-metal');assert.equal(state.roof.cafeGlass.reflection,'existing-sky');
  if(['inside','cutaway'].includes(name))assert.equal(state.roof.cafeGlass.visible,false);
  await page.locator('.directory-mall').screenshot({path:out+'/'+name+'.png'});report.views.push({name,...state});console.log(name);
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
