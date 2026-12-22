/* global window, document, __atrium, __resilience, HTMLCanvasElement */
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname)&&!new URL(origin).hostname.endsWith('.localhost'))throw Error('Use a local development server');
const out=process.env.MALL_AUDIT_OUTPUT||'output/mall-performance-20261221/resilience';
await mkdir(out,{recursive:true});
const source=process.env.MALL_AUDIT_SOURCE||'public/kaubamaja3d/atrium';
const building=JSON.parse(await readFile('public/kaubamaja3d/atrium/building-plan.json','utf8'));
const hook=`
window.__resilience={stage,invalidations:[],heldFrames:0,heldMs:0,frames:0,lastRender:null,
 snapshot(){return{state:__atrium.state,images:__atrium.productImages,needsFrame:stage.needsFrame,
  memory:{...stage.renderer.info.memory,programs:stage.renderer.info.programs.length},
  floors:stage.staticRoot.children.filter(o=>['floor','upper-gallery'].includes(o.userData.kind)&&o.material?.bumpMap).map(o=>({kind:o.userData.kind,map:o.material.map.uuid,bump:o.material.bumpMap.uuid})),
  peoplePrepared:stage.life.children.filter(o=>o.name.startsWith('People ')&&o.isInstancedMesh&&o.material.isMeshLambertMaterial).every(o=>!!o.instanceColor),
  specialMaps:['People uniformPrint','People newspaperLeft'].map(name=>!!stage.life.getObjectByName(name)?.material.map),
  catalogs:window.__catalogMessages,invalidations:this.invalidations,retainedView:{frames:this.heldFrames,ms:this.heldMs,totalFrames:this.frames}};},
 restore(){stage.renderer.forceContextLoss();setTimeout(()=>stage.renderer.forceContextRestore(),150);},
};
const originalInvalidate=stage.invalidate;stage.invalidate=function(options){
 if(options?.preserveMotion)__resilience.invalidations.push({ms:performance.now(),unfinished:stage.needsFrame,shot:stage.shot.id});
 return originalInvalidate.call(this,options);
};
const originalRender=stage.render;stage.render=function(...args){const result=originalRender.apply(this,args),now=performance.now(),d=__resilience;
 if(presented&&result&&!paused){d.frames++;if(stage.diagnostics.quality.replacingView){d.heldFrames++;d.heldMs+=d.lastRender===null?0:Math.min(250,now-d.lastRender);}}
 d.lastRender=now;return result;
};`;
const browser=await chromium.launch({channel:'chrome',headless:true}),reports=[];
try{
 for(const scenario of (process.env.MALL_AUDIT_SCENARIOS||'lifecycle,slow-photos,no-worker,no-webgl,reduced-motion,save-data').split(',')){
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:scenario==='reduced-motion'?'reduce':'no-preference',serviceWorkers:'block'});
  const report={scenario,errors:[],requests:{live:0,building:0}};reports.push(report);
  try{
   await blockPreviewTelemetry(context);
   await context.route('**/api/mall/live',route=>{report.requests.live++;return route.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}});});
   await context.route('**/api/mall/building',route=>{report.requests.building++;return route.fulfill({json:building});});
   await context.addInitScript(()=>{
    window.__catalogMessages=0;
    window.addEventListener('message',event=>{if(event.data?.type==='mall:catalog')window.__catalogMessages++;});
   });
   await context.route('**/kaubamaja3d/atrium/*.js',async route=>{
    const name=new URL(route.request().url()).pathname.split('/').at(-1);
    const body=await readFile(`${source}/${name}`,'utf8');
    await route.fulfill({contentType:'text/javascript',body:body+(name==='mall.js'?hook:'')});
   });
   if(scenario==='slow-photos')await context.route(/\/storage\/v1\/object\/public\/product-images\//,async route=>{
    if(route.request().frame().parentFrame())await new Promise(resolve=>setTimeout(resolve,3500));
    await route.continue().catch(()=>{});
   });
   if(scenario==='no-worker')await context.addInitScript(()=>{window.Worker=class{constructor(){throw Error('Worker unavailable in this test');}};});
   if(scenario==='no-webgl')await context.addInitScript(()=>{
    const getContext=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'&&!window.parent.__allowWebGL?null:getContext.call(this,type,...args);};
   });
   if(scenario==='save-data')await context.addInitScript(()=>Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true}}));
   const page=await context.newPage();page.setDefaultTimeout(60000);page.on('pageerror',e=>report.errors.push(e.message));
   page.on('console',m=>{if(scenario!=='no-webgl'&&m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
   await page.goto(origin+'/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
   const mall=page.locator('.directory-mall');
   if(['reduced-motion','save-data'].includes(scenario)){
    await page.locator('.directory-mall[data-state=idle]').waitFor();
    assert.equal(await mall.locator('iframe').count(),0);assert.deepEqual(report.requests,{live:0,building:0});
    await mall.getByRole('button',{name:'Käivita kaubamaja vaade'}).click();
   }
   if(scenario==='no-webgl'){
    await page.locator('.directory-mall[data-state=error]').waitFor();
    await page.waitForFunction(()=>document.querySelector('.directory-mall__poster img')?.naturalWidth>0);
    assert.equal(await mall.getAttribute('aria-busy'),'false');
    assert.equal(await mall.locator('iframe').count(),0,'A failed renderer must release its browsing context');
    const before={...report.requests};await page.waitForTimeout(3300);assert.deepEqual(report.requests,before,'An unavailable renderer must stop live polling');
    report.posterFallback=true;
    await page.evaluate(()=>{window.__allowWebGL=true;});
    await mall.getByRole('button',{name:'Proovi uuesti'}).click();
    await page.locator('.directory-mall[data-state=ready][data-revealed=true]').waitFor();report.retryRecovered=true;
   }else{
    await page.locator('.directory-mall[data-state=ready][data-revealed=true]').waitFor();
    const frame=page.frames().find(f=>f.url().includes('/atrium/index.html'));
    await frame.waitForFunction(()=>window.__resilience);
    report.initial=await frame.evaluate(()=>__resilience.snapshot());
    if(scenario==='slow-photos'){
     assert.ok(report.initial.images.pending>0,'Slow photos must not block opening');
     await frame.waitForFunction(()=>{const s=__resilience.snapshot();return !s.images.pending&&s.images.applied===s.images.total&&!s.needsFrame;},null,{timeout:90000});
     report.finished=await frame.evaluate(()=>__resilience.snapshot());
     assert.ok(report.finished.invalidations.length>0);
     assert.ok(report.finished.invalidations.every(i=>!i.unfinished),'Photo arrivals must not repeatedly cancel an unfinished replacement');
    }else if(scenario==='no-worker'){
     const shots=new Set();
     for(let i=0;i<30&&shots.size<4;i++){await page.waitForTimeout(1000);shots.add(await frame.evaluate(()=>__atrium.state.shot));}
     report.finished=await frame.evaluate(()=>__resilience.snapshot());
     report.shots=[...shots];assert.ok(shots.size>=4,'The sliced main-thread fallback must keep the tour moving');
     assert.equal(report.finished.state.cinema.worker,false);
    }else if(scenario==='lifecycle'){
     await frame.waitForFunction(()=>{const s=__resilience.snapshot();return !s.images.pending&&s.images.applied===s.images.total&&!s.needsFrame;});
     const before=await frame.evaluate(()=>__resilience.snapshot()),requests={...report.requests};
     await page.waitForTimeout(6500);
     const after=await frame.evaluate(()=>__resilience.snapshot());
     assert.ok(report.requests.live>=requests.live+3);
     assert.equal(report.requests.building,requests.building,'A live count refresh does not need the static building again');
     assert.equal(after.catalogs,before.catalogs,'Live counts must not resend and parse the whole catalog');
     assert.ok(after.floors.length>=2);assert.equal(new Set(after.floors.map(f=>f.map)).size,1);assert.equal(new Set(after.floors.map(f=>f.bump)).size,1);
     assert.ok(report.initial.peoplePrepared);assert.deepEqual(report.initial.specialMaps,[true,true]);
     await mall.press('Space');await frame.waitForFunction(()=>__atrium.state.paused&&!__resilience.stage.needsFrame);
     await page.waitForTimeout(250);const stopped=await frame.evaluate(()=>__atrium.state.renderedFrames),pausedRequests={...report.requests};
     await page.waitForTimeout(3300);
     assert.equal(await frame.evaluate(()=>__atrium.state.renderedFrames),stopped);assert.deepEqual(report.requests,pausedRequests);
     report.paused={frames:0,requests:0};
     await mall.press('Space');await frame.waitForFunction(n=>!__atrium.state.paused&&__atrium.state.renderedFrames>n,stopped);
     await page.locator('.store-directory__footer').scrollIntoViewIfNeeded();await frame.waitForFunction(()=>!__atrium.state.active);
     const hidden=await frame.evaluate(()=>__atrium.state.renderedFrames),hiddenRequests={...report.requests};await page.waitForTimeout(3300);
     assert.equal(await frame.evaluate(()=>__atrium.state.renderedFrames),hidden);assert.deepEqual(report.requests,hiddenRequests);report.hidden={frames:0,requests:0};
     await mall.scrollIntoViewIfNeeded();await frame.waitForFunction(()=>__atrium.state.active);
     const beforeRestore=await frame.evaluate(()=>__atrium.state);
     await frame.evaluate(()=>__resilience.restore());
     await page.locator('.directory-mall[data-state=loading]').waitFor();
     await page.locator('.directory-mall[data-state=ready]').waitFor();
     await frame.waitForFunction(before=>{const s=__atrium.state;return !__resilience.stage.needsFrame&&!s.paused&&s.quality.level<before.quality.level&&s.renderedFrames>before.renderedFrames;},beforeRestore);
     report.contextRecovered=true;report.finished=await frame.evaluate(()=>__resilience.snapshot());
    }
   }
   assert.deepEqual(report.errors,[]);report.passed=true;
   console.log(JSON.stringify({scenario,passed:true,requests:report.requests}));
  }catch(error){report.failure=error.message;throw error;}
  finally{await context.close();await writeFile(out+'/verification.json',JSON.stringify(reports,null,2));}
 }
}finally{await browser.close();}
