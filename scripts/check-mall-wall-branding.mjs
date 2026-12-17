/* global __wallBrandReview */
import {chromium,webkit,devices} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const profile=process.env.BRAND_PROFILE||'desktop',out=`output/shop-wall-names-20261216/${profile}`;
await mkdir(out,{recursive:true});
const report={profile,localOnly:true,errors:[],views:[]};
const hook=`
window.__wallBrandReview={
  stores(){return layout.shops.filter(s=>s.status==='open').map(s=>({id:s.id,name:s.name,slot:s.slot,corner:!!s.corner}));},
  async inspect(){
    const {walkable}=await import('./mall-layout.js'),T=await import('../vendor/three.module.min.js');
    const hits=[.23,2.5,5.08].flatMap(y=>new T.Raycaster(new T.Vector3(-16.2,y,-11.2),new T.Vector3(-1,0,0),0,1.45).intersectObjects(stage.staticRoot.children,true));
    const signs=stage.staticRoot.children.filter(o=>o.userData.kind==='interior-shop-sign').map(o=>{
      const face=o.children.find(m=>m.userData.part==='face'),c=face.material.map.image,ctx=c.getContext('2d'),data=ctx.getImageData(0,0,c.width,c.height).data;
      let x0=c.width,x1=-1,y0=c.height,y1=-1;
      for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(data[(y*c.width+x)*4+3]>100){x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);}
      return{...o.userData,position:o.position.toArray(),bottom:o.position.y-o.userData.height/2,top:o.position.y+o.userData.height/2,texture:[c.width,c.height],ink:[x0,y0,x1,y1],triangles:o.children.reduce((sum,m)=>sum+(m.geometry.index?.count||m.geometry.attributes.position.count)/3,0)};
    });
    return{supports:layout.cafe.supports,formerPostWalkable:walkable(layout,-17.1,-11.2,.56),formerPostHits:hits.map(h=>({distance:h.distance,name:h.object.name})),signs,products:stage.staticRoot.children.filter(o=>o.userData.productLabel).length};
  },
  async view(id,kind='front'){
    manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
    const shop=layout.shops.find(s=>s.id===id);
    const point=p=>{const c=Math.cos(shop.angle),s=Math.sin(shop.angle);return[shop.x+c*p[0]+s*p[2],p[1],shop.z-s*p[0]+c*p[2]];};
    const eye=shop.corner?[-8.5,2.7,-10.65]:point([.7,2.7,-.6]),aim=shop.corner?[-10.45,2.7,-15.6]:point([0,2.7,-shop.depth]);
    const shot=kind==='cinema'?sceneryShots(layout,stage.aspect).find(s=>s.storeId===id&&s.interior):{id:'branding:'+id,x:aim[0],height:aim[1],z:aim[2],offset:eye.map((n,i)=>n-aim[i]),perspective:true,interior:true,fov:profile==='phone'?80:72,storeId:id,motion:{zoom:1}};
    await stage.prime(shot);stage.setShot(shot);doors.update(simulation,0,time);stage.render(null,0);
    if(kind==='cinema'){stage.__cinema.age=shot.duration/2;stage.render(null,0);}
    return{shot:shot.id,glError:stage.renderer.getContext().getError()};
  }
};`.replace("profile==='phone'",String(profile==='phone'));
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
try{
  const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1600,height:1100},deviceScaleFactor:2});
  await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
  await context.route('**/kaubamaja3d/atrium/mall.js',async r=>r.fulfill({contentType:'text/javascript',body:await readFile('public/kaubamaja3d/atrium/mall.js','utf8')+hook}));
  await context.route('**/kaubamaja3d/atrium/mall-renderer.js',async r=>r.fulfill({contentType:'text/javascript',body:(await readFile('public/kaubamaja3d/atrium/mall-renderer.js','utf8')).replace('return{renderer,architecture','return{__cinema:cinema,renderer,architecture')}));
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
  await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
  await page.addStyleTag({content:`.directory-mall{height:${profile==='phone'?640:850}px!important;aspect-ratio:auto!important}`});
  await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:150000});
  const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
  report.stores=await frame.evaluate(()=>__wallBrandReview.stores());report.geometry=await frame.evaluate(()=>__wallBrandReview.inspect());
  assert.equal(report.geometry.signs.length,report.stores.reduce((sum,s)=>sum+(s.corner?2:1),0));
  assert.equal(report.geometry.products,25);assert.equal(report.geometry.formerPostWalkable,true);assert.deepEqual(report.geometry.formerPostHits,[]);
  for(const sign of report.geometry.signs){
    assert.ok(sign.bottom>sign.productTop+.1&&sign.top<4.94,'name overlaps products or cornice');
    assert.ok(sign.ink[0]>2&&sign.ink[1]>2&&sign.ink[2]<sign.texture[0]-3&&sign.ink[3]<sign.texture[1]-3,'lettering is cropped');
  }
  for(const shop of report.stores)for(const kind of profile==='phone'?['front']:['front','cinema']){
    const state=await frame.evaluate(({id,kind})=>__wallBrandReview.view(id,kind),{id:shop.id,kind});assert.equal(state.glError,0);
    const filename=`shop-${shop.slot}-${kind}.png`;await page.locator('.directory-mall').screenshot({path:out+'/'+filename});report.views.push({store:shop.name,filename,...state});
    console.log(JSON.stringify({profile,shop:shop.name,kind}));
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=error.message;throw error;}finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
