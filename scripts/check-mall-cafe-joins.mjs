/* global __cafeJoins */
import {chromium} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const phase=process.argv[2]||'after',out=`output/cafe-joins-20261216/${phase}`;
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true}),report={phase,localOnly:true,views:[],errors:[]};
try{
 const context=await browser.newContext({viewport:{width:1680,height:1180}});
 const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
 if(phase.startsWith('before'))for(const name of['mall-interior.js','mall-cafe.js','mall-layout.js'])await context.route('**/kaubamaja3d/atrium/'+name,async route=>route.fulfill({contentType:'text/javascript',body:await readFile('output/cafe-joins-20261216/before-source/web/'+name,'utf8')}));
 const hook=`window.__cafeJoins={
  async view(name){
   manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();doors.setCeiling('off');doors.update(simulation,0,time);
   const poses={'escalator-side':[[-16,11,8],[6,4.9,-10],32],escalator:[[17,10,10],[6.4,5.1,-10],38],more:[[2,9,6],[-12.5,5.1,-6],42],west:[[-21,9,6],[-12.5,4.9,-7],46],rug:[[-.5,13,-8],[-4,5.9,-14],40],overview:[[22,20,28],[0,4,-8],54]};
   const [eye,aim,fov]=poses[name],shot={id:'cafe-joins:'+name,x:aim[0],height:aim[1],z:aim[2],offset:eye.map((v,i)=>v-aim[i]),perspective:true,fov,space:'interior',motion:{zoom:1}};
   await stage.prime(shot);stage.setShot(shot);doors.update(simulation,0,time);stage.render(null,0);
   return{glError:stage.renderer.getContext().getError(),scene:stage.diagnostics};
  },layout(){return layout;}
 };`;
 await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
 await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.addStyleTag({content:'.directory-mall{height:900px!important;aspect-ratio:auto!important}'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
 await writeFile(out+'/layout.json',JSON.stringify(await frame.evaluate(()=>__cafeJoins.layout()),null,2));
 for(const name of process.env.CAFE_JOINS_VIEWS?.split(',')||['escalator','escalator-side','more','west','rug','overview']){
  const state=await frame.evaluate(name=>__cafeJoins.view(name),name);assert.equal(state.glError,0);
  await page.locator('.directory-mall').screenshot({path:out+'/'+name+'.png'});report.views.push({name,...state});console.log(name);
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
 await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();
}
