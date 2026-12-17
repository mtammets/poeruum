/* global __shopInteriorReview */
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const phase=process.argv[2]||'after';
const out=`output/shop-interiors-20261216/${phase}`;
await mkdir(out,{recursive:true});
const report={phase,errors:[],views:[],localOnly:true};
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const context=await browser.newContext({viewport:{width:1600,height:1000}});
  const hook=`
window.__shopInteriorReview={
  layout(){return layout;},
  async view(storeId,view){
    manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
    const shop=layout.shops.find(s=>s.id===storeId),d=shop.depth;
    const point=p=>{const c=Math.cos(shop.angle),s=Math.sin(shop.angle);return[shop.x+c*p[0]+s*p[2],p[1],shop.z-s*p[0]+c*p[2]];};
    const regular={front:[[0,2.6,-.6],[0,2.6,-d],68],corner:[[2.15,2.6,-.65],[-1,2.6,-d+.3],74],reverse:[[-2.15,2.6,-d+.7],[.2,2.6,0],74]};
    const corner={front:[[-8.5,2.6,-10.65],[-9.2,2.6,-15.6],74],corner:[[-3.4,2.6,-11],[-12.8,2.6,-14.5],64],reverse:[[-16.9,2.6,-13.6],[-11.8,2.6,-8.6],72],west:[[-13.2,2.6,-3.1],[-18.2,2.6,-9.6],70]};
    const pose=(shop.corner?corner:regular)[view];
    const eye=shop.corner?pose[0]:point(pose[0]),aim=shop.corner?pose[1]:point(pose[1]);
    const shot={id:'audit:'+storeId+':'+view,x:aim[0],height:aim[1],z:aim[2],offset:eye.map((n,i)=>n-aim[i]),perspective:true,interior:true,fov:pose[2],storeId,motion:{zoom:1}};
    await stage.prime(shot);stage.setShot(shot);doors.update(simulation,0,time);stage.render(null,0);
    return{eye,aim,glError:stage.renderer.getContext().getError(),diagnostics:stage.diagnostics};
  },
  async cinema(storeId){
    manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
    const shot=sceneryShots(layout,stage.aspect).find(s=>s.storeId===storeId&&s.interior);
    await stage.prime(shot);stage.setShot(shot);stage.__cinema.age=shot.duration/2;doors.update(simulation,0,time);stage.render(null,0);
    return{shot:shot.id,glError:stage.renderer.getContext().getError(),diagnostics:stage.diagnostics};
  },
  async detail(storeId,index=0){
    manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
    const shop=layout.shops.find(s=>s.id===storeId),f=shop.gallery[index],shot=productShot(shop,f,1,false,productSide(shop,f),stage.aspect);
    await stage.prime(shot);stage.setShot(shot);doors.update(simulation,0,time);stage.render(null,0);
    return{product:f.product.id,glError:stage.renderer.getContext().getError(),diagnostics:stage.diagnostics};
  },
  async probe(x,y){
    const T=await import('../vendor/three.module.min.js');
    const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(x,y),stage.camera);
    return ray.intersectObjects(stage.staticRoot.children.filter(o=>o.visible),true).slice(0,5).map(hit=>({point:hit.point.toArray(),name:hit.object.name,meta:hit.object.userData,color:hit.object.material?.color?.getHexString()}));
  },
  products(){return stage.staticRoot.children.filter(o=>o.name.startsWith('Product photograph: ')).map(o=>({shopId:o.userData.shopId,position:o.position.toArray(),dimensions:[o.material.map.image.width,o.material.map.image.height],name:o.name}));}
  ,async native(){
    stage.renderer.setRenderTarget(null);stage.renderer.clear();stage.renderer.render(stage.architecture,stage.camera);stage.renderer.render(stage.life,stage.camera);
    const T=await import('../vendor/three.module.min.js');
    const eye=new T.Vector3(-13.2,2.6,-3.1),target=new T.Vector3(-18.09,2.6,-8.7);
    const ray=new T.Raycaster(eye,target.sub(eye).normalize());
    return ray.intersectObjects([...stage.staticRoot.children,...stage.life.children],true).slice(0,8).map(hit=>({distance:hit.distance,point:hit.point.toArray(),name:hit.object.name,meta:hit.object.userData,color:hit.object.material?.color?.getHexString()}));
  }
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
  const layout=await frame.evaluate(()=>__shopInteriorReview.layout());
  await writeFile(out+'/layout.json',JSON.stringify(layout,null,2));
  report.stores=layout.shops.map(s=>({id:s.id,name:s.name,status:s.status,products:s.products.length,gallery:s.gallery.length}));
  report.productMeshes=await frame.evaluate(()=>__shopInteriorReview.products());
  assert.equal(report.productMeshes.length,layout.shops.reduce((sum,s)=>sum+s.gallery.length,0),'missing product photographs');
  for(const shop of layout.shops.filter(s=>s.status==='open'&&(!process.argv[3]||s.slot===Number(process.argv[3])))){
    const views=phase==='probe'?['cinema']:['front','corner','reverse',...(shop.corner?['west']:[]),...(phase==='after'?['cinema','detail']:[])];
    for(const view of views){
      const state=await frame.evaluate(({id,view})=>view==='cinema'?__shopInteriorReview.cinema(id):view==='detail'?__shopInteriorReview.detail(id):__shopInteriorReview.view(id,view),{id:shop.id,view});
      assert.equal(state.glError,0);
      await page.waitForTimeout(100);
      if(phase==='native')state.rays=await frame.evaluate(()=>__shopInteriorReview.native());
      if(phase==='probe')state.rays=await frame.evaluate(()=>__shopInteriorReview.probe(-.155,.257));
      const filename=`shop-${String(shop.slot).padStart(2,'0')}-${view}.png`;
      await page.locator('.directory-mall').screenshot({path:out+'/'+filename});
      report.views.push({store:shop.name,slot:shop.slot,view,filename,...state});
    }
    console.log(JSON.stringify({store:shop.name,products:shop.products.length,views:views.length}));
  }
  if(phase==='after'&&!process.argv[3]){
    await page.setViewportSize({width:390,height:844});
    report.mobile=[];
    for(const shop of layout.shops.filter(s=>s.status==='open')){
      const state=await frame.evaluate(id=>__shopInteriorReview.detail(id),shop.id);
      assert.equal(state.glError,0);
      const filename='mobile-'+shop.slot+'-detail.png';
      await page.locator('.directory-mall').screenshot({path:out+'/'+filename});
      report.mobile.push({store:shop.name,filename,...state});
    }
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
  await writeFile(out+'/verification.json',JSON.stringify(report,null,2));
  const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  await writeFile(out+'/review.html','<!doctype html><meta charset="utf-8"><title>Poodide siseviimistlus</title><style>body{background:#142c26;color:#f8efdc;font:16px system-ui;margin:28px}h1{font-size:26px}main{display:grid;grid-template-columns:1fr 1fr;gap:18px}figure{margin:0}img{width:100%;display:block}figcaption{padding:8px 0}</style><h1>Poodide siseviimistlus · '+phase+'</h1><main>'+report.views.map(v=>'<figure><img src="'+v.filename+'"><figcaption>'+escape(v.store)+' · '+v.view+'</figcaption></figure>').join('')+'</main>');
  await browser.close();
}
