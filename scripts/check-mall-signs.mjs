/* global window */
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium, webkit, devices } from '@playwright/test'

const origin=process.env.MALL_CHECK_ORIGIN||'http://kaubamaja.localhost:5177'
const profile=process.argv[2]||'desktop',out=`output/mall-signs/${profile}`
await mkdir(out,{recursive:true})
const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8')
const interior=(await readFile('public/kaubamaja3d/atrium/mall-interior.js','utf8'))
 .replace('const root=stage.staticRoot,batches=','window.__signParts=[];window.__signGlass=[];const root=stage.staticRoot,batches=')
 .replace('if(!batches.has(key))batches.set',"if(owner&&tag==='facade'){part.computeBoundingBox();window.__signParts.push({...meta,min:part.boundingBox.min.toArray(),max:part.boundingBox.max.toArray()});}if(!batches.has(key))batches.set")
 .replace('glazing.push({matrix,marking,shopId:owner,kind});','window.__signGlass.push({shopId:owner,kind,y,h,w});glazing.push({matrix,marking,shopId:owner,kind});')
const hook=`
window.__signCheck={
 groups(){return stage.staticRoot.children.filter(g=>g.userData.kind==='shop-sign-group');},
 measure(){return this.groups().map((g,index)=>{
  const m=g.children.find(m=>m.userData.part==='face'),c=m.material.map.image;
  const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let x0=c.width,y0=c.height,x1=-1,y1=-1;const rows=[];
  for(let y=0;y<c.height;y++){let lo=c.width,hi=-1;for(let x=0;x<c.width;x++)if(pixels[(y*c.width+x)*4+3]>100){lo=Math.min(lo,x);hi=Math.max(hi,x);}
   if(hi>=lo){x0=Math.min(x0,lo);x1=Math.max(x1,hi);y0=Math.min(y0,y);y1=Math.max(y1,y);rows.push({y,lo,hi});}}
  const runs=[];for(const row of rows){let last=runs.at(-1);if(!last||last.y1<row.y-1){last={y0:row.y,y1:row.y,x0:row.lo,x1:row.hi};runs.push(last);}else{last.y1=row.y;last.x0=Math.min(last.x0,row.lo);last.x1=Math.max(last.x1,row.hi);}}
  const shop=layout.shops.find(s=>s.id===g.userData.shopId);
  return{index,id:shop.id,name:shop.name,slot:shop.slot,corner:!!shop.corner,position:g.position.toArray(),angle:g.rotation.y,
   texture:[c.width,c.height],faceWidth:m.geometry.parameters.width,faceHeight:m.geometry.parameters.height,
   glyphBounds:{x0,y0,x1,y1},centerError:[(x0+x1+1)/2-c.width/2,(y0+y1+1)/2-c.height/2],
   inkHeight:(y1-y0+1)/c.height*m.geometry.parameters.height,inkWidth:(x1-x0+1)/c.width*m.geometry.parameters.width,
   parts:g.children.map(m=>m.userData.part),runs};
 });},
 async select(kind,index=0){
  manual=true;paused=false;stage.cancelPreload();let shot;
  if(kind==='front'){
   const s=this.measure()[index],a=s.angle;shot={id:'check-sign:'+index,x:s.position[0],z:s.position[2],height:2.72,
    offset:[Math.sin(a)*1.2,0,Math.cos(a)*1.2],width:Math.max(s.faceWidth+2,6.1*stage.aspect),role:'audit',motion:{zoom:1}};
  }else if(kind==='door'){const s=layout.shops[index];shot=doorShots(s,compact(),-1)[2];}
  else shot=sceneryShots(layout,stage.aspect).find(s=>s.id===kind);
  await stage.prime(shot);stage.setShot(shot);return shot.id;
 },
 report(){return{signs:this.measure(),parts:window.__signParts,glass:window.__signGlass,
  catalog:layout.shops.map(s=>({id:s.id,slot:s.slot,name:s.name,status:s.status})),state:window.__atrium.state};}
};`
const profiles={
 desktop:{engine:chromium,launch:{channel:'chrome'},context:{viewport:{width:1680,height:1050},deviceScaleFactor:1}},
 phone:{engine:webkit,launch:{},context:{...devices['iPhone 13']}},
 tablet:{engine:webkit,launch:{},context:{...devices['iPad Pro 11']}}
}
const selected=profiles[profile],browser=await selected.engine.launch({headless:true,...selected.launch}),errors=[]
try{
 const context=await browser.newContext(selected.context)
 await context.route('**/rest/v1/rpc/get_directory_presentation',r=>r.fulfill({json:{view:'3d',revision:0}}))
 await context.route('**/rest/v1/rpc/get_directory_campaign_v2',r=>r.fulfill({json:{theme:'christmas',mode:'off',revision:2,serverNow:new Date().toISOString()}}))
 await context.route('**/functions/v1/**',r=>r.fulfill({json:{ok:true}}))
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}))
 await context.route('**/api/mall/radio',r=>r.fulfill({json:{version:1,state:'unavailable',observedAt:null,serverNow:new Date().toISOString()}}))
 await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}))
 await context.route('**/kaubamaja3d/atrium/mall-interior.js',r=>r.fulfill({contentType:'text/javascript',body:interior}))
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
 await page.goto(`${origin}/?theme=default&mall=3d`)
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:90000})
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));await frame.waitForFunction(()=>window.__signCheck)
 const report=await frame.evaluate(()=>window.__signCheck.report());report.errors=errors;report.captures=[]
 for(const s of report.signs){
  assert.deepEqual(s.parts,['halo','edge','face'],`${s.name}: unexpected sign or logo mesh`)
  assert.ok(s.centerError.every(n=>Math.abs(n)<=1.5),`${s.name}: ink off centre ${s.centerError}`)
  assert.ok(s.inkHeight<=.73&&s.inkWidth<=s.faceWidth-.71,`${s.name}: insufficient sign padding (${s.inkWidth} × ${s.inkHeight})`)
  const panels=report.parts.filter(p=>p.shopId===s.id&&Math.abs(p.min[1]-4.32)<.001&&Math.abs(p.max[1]-5.32)<.001)
  assert.ok(panels.some(p=>Math.abs((p.min[0]+p.max[0])/2-(s.position[0]+Math.sin(s.angle)*.06))<.001&&Math.abs((p.min[2]+p.max[2])/2-(s.position[2]+Math.cos(s.angle)*.06))<.001),`${s.name}: text and fascia centres disagree`)
 }
 const corner=report.signs.filter(s=>s.corner)
 if(corner.length===2){assert.ok(Math.abs(corner[0].inkHeight-corner[1].inkHeight)<.005);assert.ok(Math.abs(corner[0].inkWidth-corner[1].inkWidth)<.01)}
 for(const shop of report.catalog.filter(s=>s.status==='open')){
  const glass=report.glass.filter(g=>g.shopId===shop.id&&g.kind==='front')
  assert.ok(glass.length&&glass.every(g=>Math.abs(g.y+g.h/2-4.26)<.001),`${shop.name}: glazing has not met the raised header`)
 }
 const jobs=profile==='desktop'?report.signs.map(s=>({kind:'front',index:s.index})):[]
 for(const s of report.catalog.filter(s=>s.status==='open'))jobs.push({kind:'door',index:s.slot})
 for(const kind of ['scenery:tree','scenery:atrium','scenery:escalators'])jobs.push({kind,index:0})
 for(const job of jobs){
  const id=await frame.evaluate(({kind,index})=>window.__signCheck.select(kind,index),job)
  await frame.waitForFunction(id=>window.__atrium.state.shot===id&&!window.__atrium.state.preparingShot&&!window.__atrium.state.quality.replacingView,id,{timeout:60000})
  await page.waitForTimeout(200)
  const filename=job.kind.replaceAll(':','-')+'-'+job.index+'.png';await page.locator('.directory-mall').screenshot({path:out+'/'+filename})
  report.captures.push({...job,id,filename});console.log(JSON.stringify({profile,capture:filename}))
 }
 const stress=await frame.evaluate(async()=>{
  const {createSignLettering}=await import('./mall-signs.js');const cases=['Pood','ÜÜ ÕÕ ÄÄ ÖÖ','KÄSITÖÖ JA KODUSISUSTUS','AVAVAVAVAVAVAVAVAVAVAVAVAVAVAVA'];
  return cases.map(name=>{const{canvas:c,lines}=createSignLettering(name,6.6),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let edge=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if((x<2||y<2||x>=c.width-2||y>=c.height-2)&&d[(y*c.width+x)*4+3]>100)edge++;return{name,lines,edge};});
 });
 assert.ok(stress.every(s=>s.edge===0),'Long names or diacritics clipped');report.stress=stress
 report.final=await frame.evaluate(()=>window.__atrium.state)
 assert.deepEqual(errors,[]);await writeFile(out+'/verification.json',JSON.stringify(report,null,2))
 console.log(JSON.stringify({profile,signs:report.signs.map(s=>({name:s.name,error:s.centerError,height:s.inkHeight})),fps:report.final.fps,errors}))
}finally{await browser.close()}
