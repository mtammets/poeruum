/* global window, __coffeeReview, __atrium */
import {chromium} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const out='output/staff-coffee-brand-20261216/coffee',origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true}),report={errors:[],stages:[]};
try{
 const context=await browser.newContext({viewport:{width:1680,height:1050}}),source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
 const hook=`window.__coffeeReview={begin(){paused=true;houseStaff.coffee.nextAt=houseStaff.time;houseStaff.coffee.drinkSeconds=32;},step(n=1){for(let i=0;i<n*30;i++){time+=1/30;advanceWorld(1/30);}doors.update(simulation,0,time);people.draw([layout.info.attendant,...houseStaff.actors],time);stage.render();return houseStaff.coffee.state;},async shot(kind){manual=true;scenery.reset(stage);stage.cancelPreload();const shot=kind==='cafe'?{id:'review:cafe',x:-11.8,z:-17.6,height:7.3,offset:[-4,2.4,6],perspective:true,fov:50,motion:{zoom:1}}:kind==='gate'?{id:'review:gate',x:7.2,z:-13.6,height:1.6,offset:[3,1.3,3],perspective:true,fov:62,motion:{zoom:1}}:kind==='rear'?{id:'review:rear',x:6.9,z:-12.5,height:1.6,offset:[-2.7,3.7,-1.7],perspective:true,fov:55,motion:{zoom:1}}:kind==='lift'?liftShot(layout.lift,false):kind==='escalators'?escalatorShot(false):infoDeskShot(layout,layout.info.attendant,0,false);await stage.prime(shot);stage.setShot(shot);doors.update(simulation,0,time);people.draw([layout.info.attendant,...houseStaff.actors],time);stage.render();return shot.id;}};`;
 await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
 await context.route('**/rest/v1/rpc/get_directory_presentation',r=>r.fulfill({json:{view:'3d',revision:0}}));
 await context.route('**/functions/v1/**',r=>r.fulfill({json:{ok:true}}));
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 await context.route('**/api/mall/radio',r=>r.fulfill({json:{version:1,state:'unavailable',observedAt:null,serverNow:new Date().toISOString()}}));
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
 await page.goto(origin+'/?theme=default&mall=3d');await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:90000});
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));await frame.waitForFunction(()=>window.__coffeeReview&&__atrium.staffCoffee);
 await frame.evaluate(()=>__coffeeReview.begin());
 async function capture(name,shot){const id=await frame.evaluate(k=>__coffeeReview.shot(k),shot);await frame.waitForFunction(id=>__atrium.state.shot===id&&!__atrium.state.preparingShot&&!__atrium.state.quality?.replacingView,id,{timeout:60000});await frame.evaluate(()=>__coffeeReview.step(0));await page.locator('.directory-mall').screenshot({path:`${out}/${name}.png`});report.stages.push({name,...await frame.evaluate(()=>__atrium.staffCoffee)});}
 await capture('01-working','gate');
 const goals=[['exit_gate',2,'02-gate','gate'],['going_up',8,'03-lift','lift'],['offer',1.8,'04-handoff','cafe'],['return_gate',0,'05-return','gate'],['drinking',12,'06-sip','rear'],['front_place',1.5,'07-empty-cup','gate'],['escalator_down',9,'08-down','escalators'],['collect',.5,'09-collect','gate'],['escalator_up',9,'10-up','escalators'],['wash_place',1.4,'11-return-cup','cafe']];
 for(const [phase,delay,name,shot]of goals){let state;for(let i=0;i<650;i++){state=await frame.evaluate(()=>__coffeeReview.step(.5));if(state.phase===phase)break;}assert.equal(state.phase,phase,JSON.stringify(state));await frame.evaluate(n=>__coffeeReview.step(n),delay);await capture(name,shot);}
 await frame.evaluate(()=>__coffeeReview.step(2));assert.equal(await frame.evaluate(()=>__atrium.staffCoffee.cycles),1);assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(`${out}/verification.json`,JSON.stringify(report,null,2));await browser.close();}
