/* global window, document, __atrium, __mobileRepair */
import assert from 'node:assert/strict';
import {chromium,devices} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname)&&!new URL(origin).hostname.endsWith('.localhost'))throw Error('Use a local development server');
const out=process.env.MALL_AUDIT_OUTPUT||'output/mall-mobile-repair-20261222/recovery';
await mkdir(out,{recursive:true});
const building=JSON.parse(await readFile('public/kaubamaja3d/atrium/building-plan.json','utf8'));
const browser=await chromium.launch({channel:'chrome',headless:true}),reports=[];
try{
 for(const scenario of(process.env.MALL_AUDIT_SCENARIOS||'legacy-arrays,runtime-error,context-loss,unclean-reload,boot-timeout').split(',')){
  const context=await browser.newContext({...devices['Pixel 7'],reducedMotion:'no-preference',serviceWorkers:'block'});
  const report={scenario,errors:[],requests:0};reports.push(report);
  try{
   await blockPreviewTelemetry(context);
   await context.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{get:()=>0}));
   if(scenario==='legacy-arrays')await context.addInitScript(()=>Object.defineProperty(Array.prototype,'toSorted',{configurable:true,value:undefined}));
   if(scenario==='unclean-reload')await context.addInitScript(()=>{
    const suppress=event=>{if(window.__suppressMallExit)event.stopImmediatePropagation();};
    window.addEventListener('pagehide',suppress,true);
    document.addEventListener('visibilitychange',suppress,true);
   });
   await context.route('**/api/mall/live',r=>{report.requests++;return r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}});});
   await context.route('**/api/mall/building',r=>r.fulfill({json:building}));
   await context.route('**/kaubamaja3d/atrium/mall.js',async r=>r.fulfill({contentType:'text/javascript',body:
    scenario==='boot-timeout'?'await new Promise(()=>{});':await readFile('public/kaubamaja3d/atrium/mall.js','utf8')+'\nwindow.__mobileRepair={stage};'}));
   const page=await context.newPage();page.setDefaultTimeout(75000);
   page.on('pageerror',e=>{if(!e.message.includes('Injected mall failure'))report.errors.push(e.message);});
   await page.goto(origin+'/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
   const mall=page.locator('.directory-mall');
   const ready=async()=>{
    await page.locator('.directory-mall[data-state=ready][data-revealed=true]').waitFor();
    const frame=page.frames().find(f=>f.url().includes('/atrium/index.html'));
    await frame.waitForFunction(()=>window.__mobileRepair);
    return frame;
   };
   const failed=async()=>{
    await page.locator('.directory-mall[data-state=error]').waitFor();
    assert.equal(await mall.locator('iframe').count(),0,'Release a failed renderer and its worker');
    assert.ok(await page.locator('.store-directory__card').count()>0,'Shops remain available');
    const requests=report.requests;await page.waitForTimeout(1800);assert.equal(report.requests,requests,'Stop polling after failure');
   };
   if(scenario==='boot-timeout')await failed();
   else{
    let frame=await ready();
    report.initial=await frame.evaluate(()=>__atrium.state.quality);
    assert.equal(report.initial.antialias,false);assert.equal(report.initial.cache.budget,32*1024*1024);
    if(scenario==='legacy-arrays'){
     await frame.waitForFunction(()=>__atrium.panorama.ready);
     const before=await frame.evaluate(()=>__atrium.state.renderedFrames);
     await page.waitForTimeout(20000);
     report.finished=await frame.evaluate(()=>__atrium.state);
     assert.ok(report.finished.renderedFrames>before+300,'Startup, camera preparation and quality sampling work without toSorted');
    }else if(scenario==='unclean-reload'){
     // Simulate the missing cleanup after a process kill. This deliberately
     // does not claim to emulate OS memory pressure or a physical phone.
     await page.evaluate(()=>{window.__suppressMallExit=true;});
     await page.reload({waitUntil:'domcontentloaded'});
     await page.locator('.directory-mall[data-state=idle]').waitFor();
     assert.equal(await mall.locator('iframe').count(),0,'An unclosed session must not restart automatically');
     assert.ok(await page.locator('.store-directory__card').count()>0);
     await mall.getByRole('button',{name:'Käivita kaubamaja vaade'}).click();frame=await ready();
     report.recovered=await frame.evaluate(()=>__atrium.state.quality);
     assert.equal(report.recovered.level,0);
     await page.reload({waitUntil:'domcontentloaded'});await ready();
     report.abruptExitSimulated=true;
     report.cleanReloadStartsAutomatically=true;
    }else{
     const attempts=scenario==='runtime-error'?2:1;
     for(let i=0;i<attempts;i++){
      if(scenario==='context-loss')await frame.evaluate(()=>__mobileRepair.stage.renderer.forceContextLoss());
      else await frame.evaluate(()=>setTimeout(()=>{throw Error('Injected mall failure');},0));
      await failed();
      await mall.getByRole('button',{name:'Proovi uuesti'}).click();frame=await ready();
      report.recovered=await frame.evaluate(()=>__atrium.state.quality);
      assert.equal(report.recovered.level,0);assert.equal(report.recovered.cache.budget,24*1024*1024);
      assert.equal(await mall.locator('iframe').count(),1);
     }
    }
   }
   assert.deepEqual(report.errors,[]);report.passed=true;
   console.log(JSON.stringify({scenario,passed:true}));
  }catch(error){report.failure=error.message;throw error;}
  finally{await context.close();await writeFile(out+'/verification.json',JSON.stringify(reports,null,2));}
 }
}finally{await browser.close();}
