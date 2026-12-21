/* global window, document, location, __atrium */
import assert from 'node:assert/strict';
import {chromium,devices} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createServer,request} from 'node:http';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const upstream=new URL(process.env.MALL_ORIGIN||'http://127.0.0.1:5188');
if(upstream.protocol!=='http:'||!(['localhost','127.0.0.1'].includes(upstream.hostname)||upstream.hostname.endsWith('.localhost')))throw Error('Use a local production build');
const out=process.env.MALL_AUDIT_OUTPUT||'output/mall-performance-20261221/production';await mkdir(out,{recursive:true});
const building=JSON.parse(await readFile('public/kaubamaja3d/atrium/building-plan.json','utf8')),reports=[];
// Exercise the real production server's directory routing and asset headers.
// The browser and every HTTP connection stay on loopback; only Host changes.
const proxy=createServer((incoming,outgoing)=>{
 const next=request({hostname:'127.0.0.1',port:upstream.port||80,path:incoming.url,method:incoming.method,
  headers:{...incoming.headers,host:'kaubamaja.poeruum.ee'}},response=>{outgoing.writeHead(response.statusCode,response.headers);response.pipe(outgoing);});
 next.on('error',()=>{if(!outgoing.headersSent)outgoing.writeHead(502);outgoing.end();});incoming.pipe(next);
 outgoing.on('close',()=>next.destroy());
});
await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
const origin=`http://kaubamaja.localhost:${proxy.address().port}`;
let browser;
try{
 browser=await chromium.launch({channel:'chrome',headless:true});
 for(const profile of ['desktop','slow-phone']){
  const context=await browser.newContext({...profile==='desktop'?{viewport:{width:1680,height:1050},deviceScaleFactor:2}:devices['Pixel 7'],reducedMotion:'no-preference',serviceWorkers:'block'});
  // Playwright routing disables the HTTP cache, even when CDP tries to turn
  // it back on. Supply only API fixtures through fetch; assets use real HTTP.
  await blockPreviewTelemetry(context,{routing:false});
  await context.addInitScript(building=>{
   const original=window.fetch;
   window.fetch=function(input,init){
    const path=new URL(input instanceof Request?input.url:String(input),location.href).pathname;
    const fixtures={
     '/api/mall/live':{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]},
     '/api/mall/building':building,
     '/rest/v1/rpc/get_directory_presentation':{view:'3d',revision:1},
     '/rest/v1/rpc/get_directory_campaign_v2':{theme:'christmas',mode:'off',startsAt:null,endsAt:null,revision:1,serverNow:new Date().toISOString()},
    };
    return Object.hasOwn(fixtures,path)?Promise.resolve(new Response(JSON.stringify(fixtures[path]),{status:200,headers:{'Content-Type':'application/json'}})):original.call(this,input,init);
   };
  },building);
  await context.addInitScript(()=>{
   window.__productionTasks=[];
   if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(list=>{
    for(const e of list.getEntries())window.__productionTasks.push({start:e.startTime,duration:e.duration});
   }).observe({type:'longtask',buffered:true});
  });
  if(profile==='slow-phone')await context.addInitScript(()=>{
   Object.defineProperty(navigator,'deviceMemory',{get:()=>2});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>2});
  });
  const page=await context.newPage(),cdp=await context.newCDPSession(page);
  await cdp.send('Network.enable');
  // Verify actual repeat-visit cache hits using Resource Timing below.
  await cdp.send('Network.setCacheDisabled',{cacheDisabled:false});
  if(profile==='slow-phone'){
   await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
   await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:75,downloadThroughput:200000,uploadThroughput:94000,connectionType:'cellular4g'});
  }
  for(let run=1;run<=2;run++){
   const report={profile,run,coldHttp:run===1,localOnly:true,emulation:profile!=='desktop',errors:[],samples:[]};reports.push(report);
   const onError=e=>report.errors.push(e.message);page.on('pageerror',onError);
   const started=Date.now();
   try{
    const navigation=await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:90000});
    assert.equal(navigation.status(),200,'The production document must be served successfully');
    await page.waitForFunction(()=>document.querySelector('.directory-mall__poster img')?.naturalWidth>0,null,{timeout:90000});report.posterMs=Date.now()-started;
    await page.locator('.directory-mall[data-state=ready][data-revealed=true]').waitFor({timeout:90000});report.readyMs=Date.now()-started;
    console.log(JSON.stringify({profile,run,readyMs:report.readyMs,posterMs:report.posterMs}));
    const frame=page.frames().find(f=>f.url().includes('/atrium/index.html'));
    const entry=await frame.evaluate(()=>({now:performance.now(),frames:__atrium.state.renderedFrames,tasks:window.__productionTasks}));
    report.startupTasks=entry.tasks;
    for(let i=0;i<15;i++){
     await page.waitForTimeout(2000);
     report.samples.push(await frame.evaluate(()=>({now:performance.now(),state:__atrium.state,timing:__atrium.timing,images:__atrium.productImages})));
    }
    const end=report.samples.at(-1);
    report.fps=(end.state.renderedFrames-entry.frames)*1000/(end.now-entry.now);
    report.resources=await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>({path:new URL(e.name).pathname,local:new URL(e.name).origin===window.location.origin,bytes:e.encodedBodySize,transfer:e.transferSize,duration:e.duration})));
    report.mallResources=await frame.evaluate(()=>performance.getEntriesByType('resource').map(e=>({path:new URL(e.name).pathname,local:new URL(e.name).origin===window.location.origin,bytes:e.encodedBodySize,transfer:e.transferSize,duration:e.duration})));
    report.localCacheHits=[...report.resources,...report.mallResources].filter(r=>r.local&&r.bytes>0&&r.transfer===0).length;
    report.runtimeTasks=await frame.evaluate(start=>window.__productionTasks.filter(t=>t.start>=start),entry.now);
    assert.ok(report.mallResources.some(r=>/mall-[\w-]+\.js$/.test(r.path)),'Measure bundled production code');
    assert.ok(!report.resources.some(r=>r.path.includes('/@vite/')),'The dev client must not be present');
    if(run===2)assert.ok(report.localCacheHits>0,'A repeat visit must actually reuse cached assets');
    assert.ok(report.samples.every(s=>s.state.quality.cache.bytes<=s.state.quality.cache.budget));
    assert.deepEqual(report.errors,[]);report.passed=true;
    await page.locator('.directory-mall').screenshot({path:`${out}/${profile}-${run}.png`});
    console.log(JSON.stringify({profile,run,posterMs:report.posterMs,readyMs:report.readyMs,fps:report.fps,cacheHits:report.localCacheHits,max:Math.max(...report.samples.map(s=>s.timing.max))}));
   }catch(error){report.failure=error.message;
    report.document=await page.evaluate(()=>({theme:document.querySelector('[data-directory-theme]')?.getAttribute('data-directory-theme'),mall:document.querySelector('.directory-mall')?.outerHTML})).catch(()=>null);
    await page.screenshot({path:`${out}/${profile}-${run}-failure.png`}).catch(()=>{});throw error;
   }
   finally{page.off('pageerror',onError);await writeFile(out+'/verification.json',JSON.stringify(reports,null,2));}
  }
  await context.close();
 }
}finally{await browser?.close();await new Promise(resolve=>{proxy.close(resolve);proxy.closeAllConnections();});}
