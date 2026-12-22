/* global window, document, location, parent, MutationObserver, getComputedStyle, HTMLMediaElement */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer,request} from 'node:http';
import {once} from 'node:events';
import {createGzip} from 'node:zlib';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium,webkit,devices} from '@playwright/test';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

// WebKit's FontFaceSet readiness waits for the deliberately withheld app.
// Capture the already-painted opening without waiting for that unrelated work.
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY='1';

// Test the real production HTML and byte-range media server, with a local
// settings backend. No production settings, presence or analytics are written.
const output=process.env.MALL_AUDIT_OUTPUT||'output/mall-opening-implementation';await mkdir(output,{recursive:true});
const productImage=await readFile('public/images/poeruum-email-logo.png');
const building=JSON.parse(await readFile('public/kaubamaja3d/atrium/building-plan.json','utf8'));
const campaign={theme:'christmas',mode:'off',startsAt:null,endsAt:null,revision:1,serverNow:new Date().toISOString()};
const presentation={view:'3d',revision:1};
let origin,holdApp=false,releaseApp,appGate=Promise.resolve();
const catalog=building.rooms.filter(room=>room.storeId).map((room,index)=>({
  store_id:room.storeId,store_slug:`fixture-${index}`,store_name:`Pood ${index}`,product_count:5,
  products:Array.from({length:5},(_,i)=>({id:`product-${index}-${i}`,name:`Toode ${index}.${i}`,slug:`product-${i}`,
    image_url:`https://opening-fixture.example/product-${index}-${i}.png`,price:20,stock:1})),
}));
const backend=createServer((req,res)=>{
  const fixtures={'/rest/v1/rpc/get_directory_campaign_v2':campaign,'/rest/v1/rpc/get_directory_presentation':presentation,
    '/rest/v1/rpc/storefront_seo_catalog':catalog};
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(fixtures[req.url]??[]));
});
await new Promise(resolve=>backend.listen(0,'127.0.0.1',resolve));
const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;
await new Promise(resolve=>probe.close(resolve));
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),
  VITE_SUPABASE_URL:`http://127.0.0.1:${backend.address().port}`,VITE_SUPABASE_PUBLISHABLE_KEY:'test-only'},stdio:['ignore','pipe','pipe']});
let serverErrors='';server.stderr.on('data',data=>{serverErrors+=data;});
const proxy=createServer(async(incoming,outgoing)=>{
  if(holdApp&&/^\/assets\/index-[^/]+\.js$/.test(incoming.url))await appGate;
  const next=request({hostname:'127.0.0.1',port,path:incoming.url,method:incoming.method,headers:{...incoming.headers,host:'kaubamaja.poeruum.ee'}},response=>{
    // Production is HTTPS. This loopback-only harness is HTTP; WebKit upgrades
    // localhost subresources otherwise. Retain every other CSP directive.
    const headers={...response.headers};
    if(headers['content-security-policy'])headers['content-security-policy']=headers['content-security-policy'].replace(/;?\s*upgrade-insecure-requests/g,'');
    // The deployed CDN compresses text assets. Match that transport here;
    // otherwise localhost throttling charges the uncompressed JS/CSS size.
    const compress=/gzip/.test(incoming.headers['accept-encoding']||'')&&/^(?:text\/|application\/(?:javascript|json))/.test(headers['content-type']||'');
    if(compress){delete headers['content-length'];headers['content-encoding']='gzip';headers.vary='Accept-Encoding';}
    outgoing.writeHead(response.statusCode,headers);
    if(compress)response.pipe(createGzip()).pipe(outgoing);else response.pipe(outgoing);
  });
  next.on('error',()=>{if(!outgoing.headersSent)outgoing.writeHead(502);outgoing.end();});incoming.pipe(next);
  outgoing.on('close',()=>next.destroy());
});
const reports=[];let browser;
try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Production server failed: '+serverErrors);})]);
  await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));origin=`http://kaubamaja.localhost:${proxy.address().port}`;
  const local=`http://127.0.0.1:${proxy.address().port}`;
  const response=await fetch(local+'/'),html=await response.text();
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-cache');
  assert.ok(html.includes('id="poeruum-directory-settings"'));assert.ok(html.includes('id="poeruum-directory-opening"'));
  assert.ok(!/<main[^>]*data-directory-loading/.test(html),'Known 3D settings must not emit a spinner');
  assert.ok(html.includes('<script src="/kaubamaja3d/atrium/opening-boot.js"'));
  assert.ok(html.indexOf('opening-boot.js')<html.indexOf('<script type="module"'),'The opening must precede application modules in WebKit');
  const partial=await fetch(local+'/kaubamaja3d/atrium/media/opening-v2-mobile.mp4',{headers:{Range:'bytes=0-1023'}});
  assert.equal(partial.status,206);assert.match(partial.headers.get('content-range'),/^bytes 0-1023\//);
  assert.equal((await partial.arrayBuffer()).byteLength,1024);assert.match(partial.headers.get('cache-control'),/immutable/);

  for(const profile of (process.env.MALL_OPENING_PROFILES||'desktop,phone,slow-phone,reduced-motion,save-data,autoplay-blocked').split(',')){
    const mobile=profile==='phone'||profile==='slow-phone',manual=['reduced-motion','save-data'].includes(profile);
    browser=await(profile==='phone'?webkit:chromium).launch({...(profile==='phone'?{}:{channel:'chrome'}),headless:true});
    const context=await browser.newContext({...mobile?devices[profile==='phone'?'iPhone 13':'Pixel 7']:{viewport:{width:1680,height:1050},deviceScaleFactor:2},
      reducedMotion:profile==='reduced-motion'?'reduce':'no-preference',serviceWorkers:'block'});
    await blockPreviewTelemetry(context,{routing:false});
    await context.route('https://opening-fixture.example/**',async route=>{
      await new Promise(resolve=>setTimeout(resolve,150));
      await route.fulfill({body:productImage,contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'}});
    });
    await context.addInitScript(({campaign,presentation,building,catalog,profile})=>{
      const original=window.fetch;
      window.fetch=function(input,init){
        const path=new URL(input instanceof Request?input.url:String(input),location.href).pathname;
        const fixtures={'/rest/v1/rpc/get_directory_campaign_v2':campaign,'/rest/v1/rpc/get_directory_presentation':presentation,
          '/rest/v1/rpc/get_store_directory':catalog,'/rest/v1/rpc/storefront_seo_catalog':catalog,
          '/api/mall/live':{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]},'/api/mall/building':building};
        return Object.hasOwn(fixtures,path)?Promise.resolve(new Response(JSON.stringify(fixtures[path]),{status:200,headers:{'Content-Type':'application/json'}})):original.call(this,input,init);
      };
      if(profile==='save-data')Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true}});
      if(profile==='autoplay-blocked'){
        const play=HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play=function(){return this.closest('.directory-mall__opening')?Promise.reject(new DOMException('Autoplay blocked','NotAllowedError')):play.call(this);};
      }
      if(profile==='slow-phone'){Object.defineProperty(navigator,'deviceMemory',{get:()=>2});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>2});}
      window.__openingTasks=[];
      if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(list=>{
        window.__openingTasks.push(...list.getEntries().map(e=>({start:e.startTime,duration:e.duration})));
      }).observe({type:'longtask',buffered:true});
      if(parent!==window)return;
      window.__openingEvents=[];
      let previous='';
      new MutationObserver(()=>{
        const root=document.querySelector('#root .directory-mall');if(!root)return;
        const state=[root.dataset.state,root.dataset.revealed,root.dataset.paused].join(':');
        if(state!==previous){previous=state;window.__openingEvents.push({ms:performance.now(),state});}
      }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-state','data-revealed','data-paused']});
    },{campaign,presentation,building,catalog,profile});
    const page=await context.newPage();page.setDefaultTimeout(30000);
    if(profile==='slow-phone'){
      const cdp=await context.newCDPSession(page);await cdp.send('Network.enable');await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
      await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:75,downloadThroughput:200000,uploadThroughput:94000,connectionType:'cellular4g'});
    }
    const report={profile,errors:[],requests:[],failedRequests:[],responses:[]};reports.push(report);
    page.on('pageerror',error=>report.errors.push(error.message));page.on('request',req=>report.requests.push(new URL(req.url()).pathname));
    page.on('requestfailed',req=>report.failedRequests.push({url:req.url(),failure:req.failure()}));
    page.on('response',response=>report.responses.push({url:response.url(),status:response.status()}));
    try{
      // Holding just the main application proves the opening is independent of
      // React, its lazy chunks and the client-side settings requests.
      holdApp=true;appGate=new Promise(resolve=>{releaseApp=resolve;});
      await page.goto(origin+'/',{waitUntil:'commit'});
      await page.waitForFunction(()=>document.querySelector('#poeruum-directory-opening img')?.naturalWidth>0);
      report.firstImageMs=await page.evaluate(()=>performance.now());
      await page.locator('.directory-mall__opening-toggle').waitFor({state:'visible'});
      await page.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue('--poeruum-css-ready').trim()==='1');
      const initialBounds=await page.locator('#poeruum-directory-opening .directory-mall').boundingBox();
      report.firstPaintMs=await page.evaluate(()=>performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null);
      await page.evaluate(()=>{window.__originalOpeningVideo=document.querySelector('.directory-mall__opening video');});
      if(manual){
        assert.equal(await page.locator('.directory-mall__opening video').getAttribute('src'),null);
        assert.equal(await page.locator('iframe').count(),0);
      }else if(profile==='autoplay-blocked'){
        await page.waitForFunction(()=>document.querySelector('.directory-mall__opening').__mallOpening.snapshot().age>.15);
        assert.equal(await page.locator('.directory-mall__opening').getAttribute('data-video'),null);
        assert.ok(await page.locator('.directory-mall__opening img').evaluate(img=>img.naturalWidth>0),'Keep the complete moving poster when autoplay is denied');
        report.motionBeforeAppMs=await page.evaluate(()=>performance.now());
      }else{
        await page.waitForFunction(()=>{const video=document.querySelector('.directory-mall__opening video');return video?.currentTime>.15&&!video.paused;});
        report.motionBeforeAppMs=await page.evaluate(()=>performance.now());
        const age=await page.evaluate(()=>document.querySelector('.directory-mall__opening').__mallOpening.snapshot().age);
        assert.ok(age>0);await page.locator('#poeruum-directory-opening .directory-mall').screenshot({path:`${output}/${profile}-opening.png`});
      }
      if(profile==='desktop'){
        await page.getByRole('button',{name:'Peata kaubamaja vaade'}).click();
        assert.equal(await page.locator('video').evaluate(video=>video.paused),true);
      }
      holdApp=false;releaseApp();
      await page.waitForFunction(()=>!document.getElementById('poeruum-directory-opening')&&document.querySelector('#root .directory-mall'));
      assert.equal(await page.evaluate(()=>window.__originalOpeningVideo===document.querySelector('.directory-mall__opening video')),true,'Adoption must preserve the same decoder and video clock');
      const mall=page.locator('#root .directory-mall'),finalBounds=await mall.boundingBox();
      for(const field of ['x','y','width','height'])assert.ok(Math.abs(initialBounds[field]-finalBounds[field])<2,`No layout jump: ${field} ${initialBounds[field]} -> ${finalBounds[field]}`);
      if(manual){
        assert.equal(await mall.getAttribute('data-state'),'idle');assert.equal(await mall.locator('iframe').count(),0);
        assert.ok(!report.requests.some(path=>/opening-v2-.*\.mp4$/.test(path)),'Respect reduced motion and data saving before user interaction');
        report.passed=true;continue;
      }
      if(profile==='desktop'){
        assert.equal(await mall.getAttribute('data-paused'),'true','Preserve the pause made before React');
        await mall.hover();await mall.locator('.directory-mall__pause').click();
      }
      const statusBounds=await mall.locator('.directory-mall__loading').boundingBox();assert.ok(statusBounds.width<=1&&statusBounds.height<=1,'No visible loading message');
      await page.locator('#root .directory-mall[data-state=ready][data-revealed=true]').waitFor({timeout:90000});
      report.revealedMs=await page.evaluate(()=>performance.now());
      assert.equal(await mall.locator('video').getAttribute('src'),null,'The decoder must be released after 3D takes over');
      const frame=page.frames().find(frame=>frame.url().includes('/atrium/index.html'));
      report.samples=[];
      for(let i=0;i<11;i++){
        report.samples.push(await frame.evaluate(()=>({now:performance.now(),state:window.__atrium.state,images:window.__atrium.productImages})));
        if(i<10)await page.waitForTimeout(500);
      }
      assert.ok(report.samples.every(({state})=>state.quality.cache.bytes<=state.quality.cache.budget));
      const overview=report.samples.filter(({state})=>state.shot==='atrium:1');
      if(overview.length>1)assert.ok(overview.at(-1).state.framing.zoom>overview[0].state.framing.zoom,'Opening camera must continue while product pictures arrive');
      report.tasks=await frame.evaluate(()=>window.__openingTasks);
      await mall.screenshot({path:`${output}/${profile}-ready.png`});
      const media=report.requests.filter(path=>/\/opening-v2-/.test(path));
      assert.ok(media.length);assert.ok(media.every(path=>path.includes(mobile?'mobile':'desktop')),'Download only the current screen variant');
      assert.deepEqual(report.errors,[]);report.passed=true;
    }catch(error){report.failure=error.stack;report.document=await page.evaluate(()=>({url:location.href,images:[...document.images].map(img=>({src:img.currentSrc,width:img.naturalWidth})),styles:[...document.styleSheets].map(style=>style.href)})).catch(()=>null);await page.screenshot({path:`${output}/${profile}-failure.png`,timeout:5000}).catch(()=>{});throw error;}
    finally{
      holdApp=false;releaseApp?.();report.events=await page.evaluate(()=>window.__openingEvents).catch(()=>[]);
      report.resources=await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>({path:new URL(e.name).pathname,start:e.startTime,duration:e.duration,bytes:e.encodedBodySize}))).catch(()=>[]);
      await writeFile(output+'/results.json',JSON.stringify(reports,null,2));
      console.log(JSON.stringify({profile,passed:report.passed,firstImageMs:report.firstImageMs,firstPaintMs:report.firstPaintMs,motionBeforeAppMs:report.motionBeforeAppMs,revealedMs:report.revealedMs,errors:report.errors,failure:report.failure}));
      await context.close();await browser.close();browser=null;
    }
  }
}finally{
  releaseApp?.();await browser?.close();
  await new Promise(resolve=>{proxy.close(resolve);proxy.closeAllConnections();});
  if(server.exitCode===null){server.kill('SIGTERM');await once(server,'exit');}
  await new Promise(resolve=>{backend.close(resolve);backend.closeAllConnections();});
}
