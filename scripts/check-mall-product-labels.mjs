/* global __productLabelReview */
import {chromium,webkit,devices} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const profile=process.env.LABEL_PROFILE||'desktop',out=`output/product-labels-20261216/${profile}`;
await mkdir(out,{recursive:true});
const report={profile,localOnly:true,errors:[],views:[]};
const hook=`
window.__productLabelReview={
  stores(){return layout.shops.filter(s=>s.status==='open').map(s=>({id:s.id,name:s.name,slot:s.slot,corner:!!s.corner,products:s.products}));},
  labels(){return stage.staticRoot.children.filter(o=>o.userData.productLabel).map(o=>({id:o.userData.productId,storeId:o.userData.shopId,content:o.userData.label,version:o.material.map.version,position:o.position.toArray()}));},
  image(id){return stage.staticRoot.children.find(o=>o.userData.productLabel&&o.userData.productId===id).material.map.image.toDataURL();},
  async view(id,kind='detail',index=0){
    manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
    const shop=layout.shops.find(s=>s.id===id),f=shop.gallery[index];
    const shot=kind==='cinema'?sceneryShots(layout,stage.aspect).find(s=>s.storeId===id&&s.interior):productShot(shop,f,1,stage.aspect<1.5,productSide(shop,f),stage.aspect);
    await stage.prime(shot);stage.setShot(shot);doors.update(simulation,0,time);stage.render(null,0);
    if(kind==='cinema'){stage.__cinema.age=shot.duration/2;stage.render(null,0);}
    const label=stage.staticRoot.children.find(o=>o.userData.productLabel&&o.userData.productId===f.product.id);
    const bounds=kind==='detail'?[-1,1].flatMap(x=>[-1,1].map(y=>stage.project(f.x+Math.cos(f.rotation)*shot.productFrame.width/2*x,shot.productFrame.y+shot.productFrame.height/2*y,f.z-Math.sin(f.rotation)*shot.productFrame.width/2*x))):[];
    return{kind,store:shop.name,product:f.product,caption:label.userData.label,shot:shot.id,bounds,glError:stage.renderer.getContext().getError()};
  },
  async edited(id,values){
    const stores=structuredClone(latest.stores),product=stores.flatMap(s=>s.products||[]).find(p=>p.id===id);
    Object.assign(product,values);
    const before=stage.staticRoot.children.map(o=>o.uuid).join('|');
    await apply({...latest,stores});
    const sameArchitecture=before===stage.staticRoot.children.map(o=>o.uuid).join('|');
    await stage.prime(stage.shot);stage.render(null,0);
    return{sameArchitecture,labels:this.labels()};
  }
};`;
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
  report.stores=await frame.evaluate(()=>__productLabelReview.stores());
  report.labels=await frame.evaluate(()=>__productLabelReview.labels());
  assert.equal(report.labels.length,report.stores.reduce((sum,s)=>sum+s.products.length,0));
  for(const shop of report.stores){
    for(const kind of profile==='phone'?['detail']:['cinema','detail']){
      const state=await frame.evaluate(({id,kind,index})=>__productLabelReview.view(id,kind,index),{id:shop.id,kind,index:shop.corner?1:0});
      assert.equal(state.glError,0);
      for(const p of state.bounds)assert.ok(Math.abs(p.x)<.95&&Math.abs(p.y)<.95&&p.z>=-1&&p.z<=1,'caption or photograph falls outside product close-up');
      const filename=`shop-${shop.slot}-${kind}.png`;
      await page.locator('.directory-mall').screenshot({path:out+'/'+filename});report.views.push({filename,...state});
    }
    const data=await frame.evaluate(id=>__productLabelReview.image(id),shop.products[shop.corner?1:0].id);
    await writeFile(out+`/label-${shop.slot}.png`,Buffer.from(data.split(',')[1],'base64'));
    console.log(JSON.stringify({profile,shop:shop.name,prices:shop.products.map(p=>({name:p.name,price:p.price,salePrice:p.salePrice}))}));
  }
  const sample=report.stores[0].products[0];
  await frame.evaluate(id=>__productLabelReview.view(id),report.stores[0].id);
  report.edit=await frame.evaluate(id=>__productLabelReview.edited(id,{name:'Käsitsi valmistatud tass',price:39.9,salePrice:29.9}),sample.id);
  assert.equal(report.edit.sameArchitecture,true);
  const edited=report.edit.labels.find(l=>l.id===sample.id);
  assert.equal(edited.content.name,'Käsitsi valmistatud tass');
  assert.equal(edited.content.price.replace(/\s/g,' '),'29,90 €');
  assert.equal(edited.content.previousPrice.replace(/\s/g,' '),'39,90 €');
  assert.equal(report.edit.labels.filter(l=>l.version!==report.labels.find(p=>p.id===l.id).version).length,1,'unchanged label canvases were redrawn');
  await page.locator('.directory-mall').screenshot({path:out+'/test-discount-update.png'});
  const unchanged=await frame.evaluate(id=>__productLabelReview.edited(id,{}),sample.id);
  assert.deepEqual(unchanged,report.edit,'identical catalogue refresh repainted labels');
  report.missing=await frame.evaluate(id=>__productLabelReview.edited(id,{price:null,salePrice:null}),sample.id);
  assert.equal(report.missing.sameArchitecture,true);assert.equal(report.missing.labels.find(l=>l.id===sample.id).content.price,'Hind lisamisel');
  await frame.evaluate(({id,values})=>__productLabelReview.edited(id,values),{id:sample.id,values:sample});
  assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=error.message;throw error;}finally{
  await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();
}
