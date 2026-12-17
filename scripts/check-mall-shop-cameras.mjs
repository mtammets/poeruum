/* global __shopCinemaReview, __atrium */
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const out='output/shop-cameras-20261216',report={errors:[],views:[]};
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const context=await browser.newContext({viewport:{width:1600,height:1000}});
  const hook=`
window.__shopCinemaReview={
  list(){return sceneryShots(layout,stage.aspect).filter(s=>s.storeId);},
  catalog(){return layout.shops.filter(s=>s.status==='open').map(({id,name})=>({id,name}));},
  async view(id){manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
    const shot=this.list().find(s=>s.id===id);await stage.prime(shot);stage.setShot(shot);this.seek(shot.duration/2);return shot;},
  seek(age){stage.__cinema.age=age;doors.update(simulation,0,time);stage.render(null,0);},
  state(){return{...__atrium.state,cameraEye:stage.camera.position.toArray(),glError:stage.renderer.getContext().getError()};},
  play(){manual=true;paused=false;},
  async automatic(){manual=false;paused=false;scenery.reset(stage,{forgetSequence:true});scenery.cursor=4;directCamera(true);},
};`;
  for(const file of['mall.js','mall-renderer.js'])await context.route('**/kaubamaja3d/atrium/'+file,async route=>{
    let body=await readFile('public/kaubamaja3d/atrium/'+file,'utf8');
    body=file==='mall.js'?body+hook:body.replace('return{renderer,architecture','return{__cinema:cinema,renderer,architecture');
    await route.fulfill({contentType:'text/javascript',body});
  });
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
  await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
  const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
  const catalog=await frame.evaluate(()=>__shopCinemaReview.catalog()),views=await frame.evaluate(()=>__shopCinemaReview.list());
  report.stores=catalog;assert.equal(views.length,catalog.length*2);
  for(const [i,view]of views.entries()){
    await frame.evaluate(id=>__shopCinemaReview.view(id),view.id);
    const item={id:view.id,name:catalog.find(s=>s.id===view.storeId).name,kind:view.cinema.kind,interior:!!view.interior,frames:[]};
    for(const [name,part]of[['start',0],['middle',.5],['end',1]]){
      await frame.evaluate(age=>__shopCinemaReview.seek(age),view.duration*part);await page.waitForTimeout(80);
      const filename='shop-'+String(i+1).padStart(2,'0')+'-'+name+'.png';
      await page.locator('.directory-mall').screenshot({path:out+'/'+filename});
      const state=await frame.evaluate(()=>__shopCinemaReview.state());assert.equal(state.glError,0);assert.ok(state.cinema?.worker);assert.equal(state.acoustics.room,view.interior?'shop':'atrium');item.frames.push({name,filename,eye:state.cameraEye,acoustics:state.acoustics});
    }
    report.views.push(item);console.log(JSON.stringify({view:i+1,name:item.name,kind:item.kind,interior:item.interior}));
  }
  await page.setViewportSize({width:390,height:844});
  report.mobile=[];
  for(const view of views.filter((_,i)=>i%2===0)){
    await frame.evaluate(id=>__shopCinemaReview.view(id),view.id);
    const filename='mobile-'+view.storeId+'.png';await page.locator('.directory-mall').screenshot({path:out+'/'+filename});
    assert.equal((await frame.evaluate(()=>__shopCinemaReview.state())).glError,0);report.mobile.push({id:view.id,filename});
  }
  await page.setViewportSize({width:1600,height:1000});await frame.evaluate(id=>__shopCinemaReview.view(id),views[0].id);
  await frame.evaluate(()=>__shopCinemaReview.play());await page.waitForTimeout(600);
  const moving=await frame.evaluate(()=>__shopCinemaReview.state());await page.waitForTimeout(700);
  assert.notDeepEqual((await frame.evaluate(()=>__shopCinemaReview.state())).cameraEye,moving.cameraEye);
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(200);
  const held=await frame.evaluate(()=>__shopCinemaReview.state());await page.waitForTimeout(500);
  assert.deepEqual((await frame.evaluate(()=>__shopCinemaReview.state())).cameraEye,held.cameraEye);report.reducedMotion=true;
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
  await frame.evaluate(()=>__shopCinemaReview.automatic());report.automatic=[];
  for(const id of[views[0].id,views[1].id,'scenery:tree']){
    await frame.waitForFunction(id=>__atrium.state.shot===id,id,{timeout:45000});
    const state=await frame.evaluate(()=>__shopCinemaReview.state());assert.equal(state.manual,false);assert.equal(state.paused,false);
    report.automatic.push({id,cinema:!!state.cinema});
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
  await writeFile(out+'/verification.json',JSON.stringify(report,null,2));
  const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  await writeFile(out+'/review.html','<!doctype html><meta charset="utf-8"><title>Poodide kaameraplaanid</title><style>body{background:#142c26;color:#f8efdc;font:16px system-ui;margin:28px}h1{font-size:26px}main{display:grid;grid-template-columns:1fr 1fr;gap:18px}figure{margin:0}img{width:100%;display:block}figcaption{padding:8px 0}</style><h1>Poodide kaameraplaanid · kohalik eelvaade</h1><main>'+report.views.map(v=>'<figure><img src="'+v.frames.find(f=>f.name==='middle').filename+'"><figcaption>'+escape(v.name)+' · '+(v.interior?'sisevaade':'poe ees')+' · '+v.kind+'</figcaption></figure>').join('')+'</main>');
  await browser.close();
}
