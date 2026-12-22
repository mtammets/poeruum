/* global __smoothness, __atrium, window, document */
import assert from 'node:assert/strict';
import {chromium,webkit,devices} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const profile=process.env.SMOOTH_PROFILE||'desktop',version=process.env.SMOOTH_VERSION||'after';
const out=process.env.SMOOTH_OUTPUT||`output/mall-smoothness-20261216/${version}-${profile}`;
const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname)&&!new URL(origin).hostname.endsWith('.localhost'))throw Error('Use a local server');
await mkdir(out,{recursive:true});
const phone=profile==='phone'||profile==='low-phone',apple=profile==='phone'||profile==='tablet';
const report={profile,version,localOnly:true,emulation:profile!=='desktop',errors:[],phases:[]};let crowd=0;
const hook=`
window.__smoothness={label:null,frames:[],syncReads:0,asyncReads:0,
 begin(now,elapsed){if(this.label)this.current={label:this.label,now,elapsed,shot:stage.shot.id,prepare:0,cost:{}};},
 measure(name,fn){const start=performance.now();try{return fn();}finally{if(this.current)this.current.cost[name]=(this.current.cost[name]||0)+performance.now()-start;}},
 end(start){if(!this.current)return;this.current.cpu=performance.now()-start;this.current.programs=stage.renderer.info.programs.length;this.frames.push(this.current);this.current=null;},
 async fixed(id){manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
  const shot=id==='overview'?hero():sceneryShots(layout,stage.aspect).find(s=>s.id===id);
  await stage.prime(shot);stage.commitShot(shot);paused=false;},
 tour(){manual=false;paused=false;scenery.reset(stage,{forgetSequence:true});directCamera(true);},
 snapshot(){const d=stage.diagnostics,mesh=stage.life.getObjectByName('Interior panoramic LED');
  const textures=Object.entries(mesh?.material.uniforms||{}).filter(([,u])=>u.value?.isTexture).map(([name,u])=>({name,width:u.value.image.width,height:u.value.image.height}));
  return{state:__atrium.state,panorama:__atrium.panorama,textures,textureBytes:textures.reduce((n,t)=>n+t.width*t.height*4*4/3,0),
   memory:{...stage.renderer.info.memory,programs:stage.renderer.info.programs.length,heap:performance.memory?.usedJSHeapSize},
   syncReads:this.syncReads,asyncReads:this.asyncReads,quality:d.quality,scenery:__atrium.scenery};},
 read(){return{frames:this.frames,snapshot:this.snapshot(),longTasks:window.__smoothLongTasks,resources:performance.getEntriesByType('resource').map(e=>({path:e.name,duration:e.duration,bytes:e.encodedBodySize}))};}
};
const smoothPrepare=stage.prepareNext;stage.prepareNext=function(...args){const start=performance.now();try{return smoothPrepare.apply(this,args);}finally{if(__smoothness.current)__smoothness.current.prepare+=performance.now()-start;}};
for(const [object,key,name]of[[stage,'render','render'],[people,'draw','people'],[simulation,'advance','simulation']]){const original=object[key];object[key]=function(...args){return __smoothness.measure(name,()=>original.apply(this,args));};}
for(const name of['readRenderTargetPixels','readRenderTargetPixelsAsync']){const fn=stage.renderer[name];if(fn)stage.renderer[name]=function(...args){__smoothness[name.endsWith('Async')?'asyncReads':'syncReads']++;return fn.apply(this,args);};}
`;
const browser=await(apple?webkit:chromium).launch({headless:true,...(apple?{}:{channel:'chrome'})});
const quantile=(a,p)=>{const s=a.toSorted((a,b)=>a-b);return s[Math.min(s.length-1,Math.floor(s.length*p))]??null;};
const stat=a=>({p50:quantile(a,.5),p95:quantile(a,.95),p99:quantile(a,.99),max:a.length?Math.max(...a):null});
let page,frame;
try{
 const context=await browser.newContext(profile==='desktop'?{viewport:{width:1680,height:1050},deviceScaleFactor:2,reducedMotion:'no-preference'}:
  {...devices[profile==='tablet'?'iPad Pro 11':apple?'iPhone 13':'Pixel 7'],reducedMotion:'no-preference'});
 await blockPreviewTelemetry(context);
 await context.addInitScript(()=>{
  window.__smoothLongTasks=[];
  if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(list=>{
   for(const e of list.getEntries())window.__smoothLongTasks.push({start:e.startTime,duration:e.duration});
  }).observe({type:'longtask',buffered:true});
 });
 if(profile==='low-phone')await context.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>2});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>2});});
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:crowd,stores:[]}}));
 await context.route('**/kaubamaja3d/atrium/*.js',async r=>{
  const name=new URL(r.request().url()).pathname.split('/').at(-1);
  let body=await readFile(`${process.env.SMOOTH_SOURCE||(version==='before'?'output/mall-smoothness-20261216/before':'public/kaubamaja3d/atrium')}/${name}`,'utf8');
  if(name==='mall.js'){
   body=body.replace('const frameStarted=performance.now();','const frameStarted=performance.now();window.__smoothness.begin(now,elapsed);');
   body=body.replace('frames++;if(now-fpsStart>2000)','window.__smoothness.end(frameStarted);frames++;if(now-fpsStart>2000)')+hook;
  }
  await r.fulfill({contentType:'text/javascript',body});
 });
 page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
 if(profile==='low-phone'){const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});report.cpuSlowdown=4;}
 const began=Date.now();await page.goto(origin+'/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:180000});report.readyMs=Date.now()-began;
 frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));await frame.waitForFunction(()=>window.__smoothness);
 report.startup=await frame.evaluate(()=>{
  const gl=document.querySelector('canvas').getContext('webgl2'),debug=gl.getExtension('WEBGL_debug_renderer_info');
  return{tasks:window.__smoothLongTasks,images:__atrium.productImages,quality:__atrium.state.quality,
   renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)};
 });
 console.log(JSON.stringify({profile,version,readyMs:report.readyMs}));
 const sample=async(label,seconds,action)=>{
  await frame.evaluate(label=>{__smoothness.label=label;},label);if(action)await action();
  await page.waitForTimeout(seconds*1000);await frame.evaluate(()=>{__smoothness.label=null;});
  const data=await frame.evaluate(()=>__smoothness.read()),frames=data.frames.filter(f=>f.label===label),interval=frames.map(f=>f.elapsed);
  const cuts=frames.filter((f,i)=>!i||f.shot!==frames[i-1].shot).map(f=>f.shot);
  const result={label,frames:frames.length,fps:frames.length*1000/interval.reduce((n,t)=>n+t,0),interval:stat(interval),cpu:stat(frames.map(f=>f.cpu)),prepare:stat(frames.map(f=>f.prepare)),
   over50:interval.filter(t=>t>51).length,over100:interval.filter(t=>t>100).length,cuts,...data.snapshot};
  report.phases.push(result);await writeFile(out+'/measurements.json',JSON.stringify(data));await writeFile(out+'/verification.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify({profile,version,label,fps:result.fps,p95:result.interval.p95,cpuP95:result.cpu.p95,max:result.interval.max,cuts:cuts.length,level:result.quality.level,syncReads:result.syncReads,asyncReads:result.asyncReads}));
 };
 await frame.evaluate(()=>__smoothness.fixed('overview'));await sample('overview',12);
 await page.locator('.directory-mall').hover();await page.locator('.directory-mall__fullscreen').click();await page.locator('.directory-mall[data-fullscreen=true]').waitFor();
 await frame.evaluate(()=>__smoothness.fixed('overview'));await sample('fullscreen',12);
 await sample('tour',Number(process.env.SMOOTH_TOUR_SECONDS)||80,()=>frame.evaluate(()=>__smoothness.tour()));
 await frame.evaluate(()=>__smoothness.fixed('scenery:cafe-atrium'));await sample('cafe',8);
 await page.locator('.directory-mall').screenshot({path:out+'/cafe.png'});
 if(version!=='before'){
  crowd=24;await frame.evaluate(()=>__smoothness.tour());await sample('visitors',25);
  const viewport=page.viewportSize();await page.setViewportSize({width:viewport.height,height:viewport.width});
  await sample('rotate',10);
  assert.ok(report.phases.every(p=>p.quality.cache.bytes<=p.quality.cache.budget));
  assert.equal(report.phases.at(-1).syncReads,0,'Preparing a shot must not block on synchronous GPU readback');
  if(phone){
   assert.ok(report.phases.at(-1).textureBytes<8*1024*1024,'Phone LED atlases stay below 8 MiB');
   assert.ok(report.phases.every(p=>!p.quality.antialias&&p.quality.cache.budget<=32*1024*1024),'Mobile startup must keep its memory budget without multisampling');
  }
  if(!apple){
   await page.evaluate(()=>document.exitFullscreen());await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
   await frame.waitForFunction(()=>!__atrium.state.active);const before=await frame.evaluate(()=>__atrium.state.renderedFrames);
   await page.waitForTimeout(1500);const after=await frame.evaluate(()=>__atrium.state.renderedFrames);assert.equal(after,before);report.hiddenFrames=after-before;
  }
 }
 const steady=report.phases.filter(p=>p.label!=='rotate');
 report.budget={targetFPS:30,minimumFPS:28,p95LimitMs:50,passed:steady.every(p=>p.fps>=28&&p.interval.p95<=50)};
 assert.ok(report.budget.passed,'Steady views must average at least 28 fps with p95 frame intervals at most 50 ms');
 assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=error.message;throw error;}
finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
