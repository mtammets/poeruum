/* global __shopfrontReview */
import {chromium,webkit,devices} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const profile=process.env.FRONT_PROFILE||'desktop',phase=process.env.FRONT_PHASE||'after';
const out=`output/shop-open-fronts-20261216/${phase}/${profile}`;
await mkdir(out,{recursive:true});
const report={profile,phase,localOnly:true,errors:[],views:[]};
const hook=`
window.__shopfrontReview={
  stores(){return layout.shops.filter(s=>s.status==='open').map(s=>({id:s.id,name:s.name,slot:s.slot,corner:!!s.corner}));},
  async inspect(){
    manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
    const T=await import('../vendor/three.module.min.js'),{toWorld,walkable,route}=await import('./mall-layout.js');
    doors.update(simulation,0,time);stage.scene?.updateMatrixWorld(true);stage.staticRoot.updateMatrixWorld(true);stage.life.updateMatrixWorld(true);
    const openings=layout.shops.filter(s=>s.status==='open').map(s=>{
      const hits=[];
      for(const x of[-1.55,-.9,0,.9,1.55])for(const y of[.35,1.45,3.34,3.8,4.2]){
        const from=toWorld(s,x,.6),direction=new T.Vector3(-Math.sin(s.angle),0,-Math.cos(s.angle));
        const intersections=new T.Raycaster(new T.Vector3(from.x,y,from.z),direction,0,1.1).intersectObjects([...stage.staticRoot.children,...stage.life.children],true);
        for(const h of intersections)if(h.object.isMesh)hits.push({x,y,name:h.object.name,kind:h.object.userData.kind,distance:h.distance});
      }
      const approaches=[-.95,0,.95].map(x=>{const p=toWorld(s,x,0);return{x,walkable:walkable(layout,p.x,p.z,.56)};});
      return{id:s.id,name:s.name,hits,approaches,route:route(layout,layout.spawn,s.gallery[0]?.spot||s.inside).length};
    });
    const meshes=stage.life.children.filter(m=>/glaz|door|glass markings/i.test(m.name)).map(m=>({name:m.name,count:m.count??null,panes:m.userData.panes?.length??null}));
    const frames=stage.life.children.find(m=>m.name==='Entrance sliding door frames'||m.name==='Sliding door frames');
    const probe=Object.create(simulation,{entryOpen:{value:false,writable:true}});doors.update(probe,1,time);const closed=Array.from(frames.instanceMatrix.array);
    probe.entryOpen=true;doors.update(probe,1,time);const opened=Array.from(frames.instanceMatrix.array);doors.update(simulation,1,time);
    return{openings,meshes,entryMoves:closed.some((n,i)=>n!==opened[i]),signs:stage.staticRoot.children.filter(o=>o.userData.kind==='interior-shop-sign').length,products:stage.staticRoot.children.filter(o=>o.userData.productLabel).length};
  },
  async view(id,kind='front'){
    manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
    const shop=layout.shops.find(s=>s.id===id),point=p=>{const c=Math.cos(shop.angle),s=Math.sin(shop.angle);return[shop.x+c*p[0]+s*p[2],p[1],shop.z-s*p[0]+c*p[2]];};
    const eye=point([0,2.7,PHONE?8.6:5.1]),aim=point([0,2.7,-.2]);
    const shot=kind==='cinema'?sceneryShots(layout,stage.aspect).find(s=>s.storeId===id&&s.interior):{id:'shopfront-review:'+id,x:aim[0],height:aim[1],z:aim[2],offset:eye.map((n,i)=>n-aim[i]),perspective:true,fov:PHONE?77:62,storeId:id,motion:{zoom:1}};
    await stage.prime(shot);stage.setShot(shot);doors.update(simulation,0,time);stage.render(null,0);
    if(kind==='cinema'){stage.__cinema.age=shot.duration/2;stage.render(null,0);}
    return{shot:shot.id,glError:stage.renderer.getContext().getError()};
  }
};`.replaceAll('PHONE',String(profile==='phone'));
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
try{
  const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1600,height:1100},deviceScaleFactor:1.5});
  await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
  await context.route('**/kaubamaja3d/atrium/mall.js',async r=>r.fulfill({contentType:'text/javascript',body:await readFile('public/kaubamaja3d/atrium/mall.js','utf8')+hook}));
  await context.route('**/kaubamaja3d/atrium/mall-renderer.js',async r=>r.fulfill({contentType:'text/javascript',body:(await readFile('public/kaubamaja3d/atrium/mall-renderer.js','utf8')).replace('return{renderer,architecture','return{__cinema:cinema,renderer,architecture')}));
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
  await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
  await page.addStyleTag({content:`.directory-mall{height:${profile==='phone'?640:850}px!important;aspect-ratio:auto!important}`});
  await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:150000});
  const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
  report.stores=await frame.evaluate(()=>__shopfrontReview.stores());report.geometry=await frame.evaluate(()=>__shopfrontReview.inspect());
  if(phase==='after'){
    for(const s of report.geometry.openings){assert.deepEqual(s.hits,[],s.name+' entrance is obstructed');assert.ok(s.approaches.every(p=>p.walkable),s.name+' has a narrower invisible doorway');assert.ok(s.route>0,s.name+' is unreachable');}
    assert.ok(report.geometry.entryMoves,'main entrance no longer opens');assert.equal(report.geometry.products,25);assert.equal(report.geometry.signs,7);
    assert.equal(report.geometry.meshes.find(m=>m.name==='Entrance sliding door frames')?.count,10);assert.ok(!report.geometry.meshes.some(m=>m.name==='Shop glazing'));
  }
  for(const shop of report.stores)for(const kind of profile==='phone'||phase==='before'?['front']:['front','cinema']){
    const state=await frame.evaluate(({id,kind})=>__shopfrontReview.view(id,kind),{id:shop.id,kind});assert.equal(state.glError,0);
    const filename=`shop-${shop.slot}-${kind}.png`;await page.locator('.directory-mall').screenshot({path:out+'/'+filename});report.views.push({store:shop.name,filename,...state});
    console.log(JSON.stringify({profile,phase,shop:shop.name,kind}));
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=error.message;throw error;}finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
