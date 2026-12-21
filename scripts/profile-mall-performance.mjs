/* global __mallPerf, __atrium, window, document */
import {chromium,webkit,devices} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const profile=process.env.PERF_PROFILE||'desktop',variant=process.env.PERF_VARIANT||'baseline',out=process.env.PERF_OUTPUT||`output/mall-performance-20261216/${profile}${variant==='baseline'?'':'-'+variant}`;
const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname)&&!new URL(origin).hostname.endsWith('.localhost'))throw Error('Use a local development server');
await mkdir(out,{recursive:true});
const report={profile,variant,localOnly:true,errors:[],phases:[],emulation:profile==='phone'};
const hook=`
window.__mallPerf={stage,frames:[],samples:[],gpu:[],builds:[],requests:[],label:null,current:null,queries:[],sequence:0,
 measure(name,fn){const start=performance.now();try{return fn();}finally{if(this.current)this.current.cost[name]=(this.current.cost[name]||0)+performance.now()-start;}},
 begin(now,elapsed,dt){
  if(!this.label)return;
  this.current={n:++this.sequence,label:this.label,now,elapsed,dt,start:performance.now(),shot:stage.shot.id,cinema:!!stage.shot.cinema,cost:{}};
  const gl=stage.renderer.getContext();
  if(this.ext===undefined)this.ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if(this.ext){
   while(this.queries.length&&gl.getQueryParameter(this.queries[0].query,gl.QUERY_RESULT_AVAILABLE)){
    const item=this.queries.shift(),disjoint=gl.getParameter(this.ext.GPU_DISJOINT_EXT);
    if(!disjoint)this.gpu.push({label:item.label,shot:item.shot,n:item.n,ms:gl.getQueryParameter(item.query,gl.QUERY_RESULT)/1e6});
    gl.deleteQuery(item.query);
   }
   if(this.sequence%10===0&&this.queries.length<3){const query=gl.createQuery();gl.beginQuery(this.ext.TIME_ELAPSED_EXT,query);this.activeQuery={query,label:this.label,shot:stage.shot.id,n:this.sequence};}
  }
  stage.renderer.info.autoReset=false;stage.renderer.info.reset();
 },
 end(){
  const f=this.current;if(!f)return;
  if(this.activeQuery){stage.renderer.getContext().endQuery(this.ext.TIME_ELAPSED_EXT);this.queries.push(this.activeQuery);this.activeQuery=null;}
  const state=stage.__perfState(),info=stage.renderer.info;
  Object.assign(f,{cpu:performance.now()-f.start,shot:stage.shot.id,cinema:!!stage.shot.cinema,draws:info.render.calls,triangles:info.render.triangles,
   preparing:state.pending?.id||null,tile:state.pending?.tile,bakes:state.bakes,level:stage.quality.level,held:state.held});
  delete f.start;this.frames.push(f);this.current=null;
  if(this.sequence%30===0)this.samples.push(this.snapshot());
 },
 snapshot(){const d=stage.diagnostics,c=stage.__perfCinema,info=stage.renderer.info;
  const bytes=g=>{const arrays=new Set(Object.values(g.attributes).map(a=>a.array));if(g.index)arrays.add(g.index.array);return[...arrays].reduce((n,a)=>n+a.byteLength,0);};
  return{now:performance.now(),label:this.label,shot:stage.shot.id,people:simulation.people.length,queued:simulation.waiting.size,represented:livePopulation.count,
   heap:performance.memory?{used:performance.memory.usedJSHeapSize,total:performance.memory.totalJSHeapSize}:null,
   resources:{...info.memory,programs:info.programs?.length,cinemaProxies:c.proxies.size,cinemaBytes:[...c.proxies.values()].reduce((n,p)=>n+bytes(p.geometry),0)},
   quality:d.quality,resolution:d.resolution,cinema:d.cinema};
 },
 beginPhase(label){this.label=label;return this.snapshot();},
 endPhase(){const result=this.snapshot();this.label=null;return result;},
 async fixed(id){manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();const shot=id==='overview'?hero():sceneryShots(layout,stage.aspect).find(s=>s.id===id);
  if(!shot)throw Error('Missing camera '+id);const start=performance.now();await stage.prime(shot);stage.commitShot(shot);paused=false;return{shot:shot.id,readyMs:performance.now()-start};},
 tour(){manual=false;paused=false;scenery.reset(stage,{forgetSequence:true});directCamera(true);},
 stop(){manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();},
 crowd(){return{people:simulation.people.length,queued:simulation.waiting.size,represented:livePopulation.count};},
 async ready(id){manual=true;scenery.reset(stage);stage.cancelPreload();const shot=sceneryShots(layout,stage.aspect).find(s=>s.id===id);const start=performance.now();
  stage.preload(shot,true);while(!stage.hasShot(shot)){await new Promise(r=>setTimeout(r,50));if(performance.now()-start>45000)throw Error('Camera preparation timed out: '+id);}
  stage.commitShot(shot);return{shot:id,readyMs:performance.now()-start};},
 read(){const gl=stage.renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info');return{frames:this.frames,samples:this.samples,gpu:this.gpu,builds:this.builds,
  timerAvailable:!!this.ext,renderer:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),longTasks:window.__perfLongTasks||[],
  resources:performance.getEntriesByType('resource').map(e=>({path:new URL(e.name).pathname,duration:e.duration,bytes:e.encodedBodySize,transfer:e.transferSize})),state:__atrium.state};}
};
for(const name of['prepareNext','render']){const fn=stage[name];stage[name]=function(...args){return __mallPerf.measure(name,()=>fn.apply(this,args));};}
for(const [name,fn]of[['world',advanceWorld],['editing',directCamera],['population',liveTick]]){
 const wrap=(...args)=>__mallPerf.measure(name,()=>fn(...args));if(name==='world')advanceWorld=wrap;else if(name==='editing')directCamera=wrap;else liveTick=wrap;
}
const cinema=stage.__perfCinema,prepare=cinema.prepareNext,finish=cinema.finish;
cinema.prepareNext=function(...args){const result=prepare.apply(this,args);if(this.pending&&!this.pending.perfStart)this.pending.perfStart=performance.now();return result;};
cinema.finish=function(job,geometry){__mallPerf.builds.push({label:__mallPerf.label,id:job.id,ms:job.perfStart?performance.now()-job.perfStart:null,triangles:geometry.index.count/3,worker:!!this.worker});return finish.call(this,job,geometry);};
`;
const browser=await(profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
let frame,page,cdp,crowdCount=0;
const quantile=(values,p)=>{const a=values.filter(Number.isFinite).toSorted((a,b)=>a-b);return a.length?a[Math.min(a.length-1,Math.floor(a.length*p))]:null;};
function summarize(data,label){
 const frames=data.frames.filter(f=>f.label===label),g=data.gpu.filter(f=>f.label===label),snap=data.samples.filter(s=>s.label===label);
 const values=name=>frames.map(f=>f[name]),stat=a=>({p50:quantile(a,.5),p95:quantile(a,.95),p99:quantile(a,.99),max:a.length?Math.max(...a):null});
 const groups=[];for(const f of frames){let group=groups.at(-1);if(group?.shot!==f.shot){group={shot:f.shot,frames:0,ms:0};groups.push(group);}group.frames++;group.ms+=f.elapsed;}
 const seconds=frames.reduce((n,f)=>n+f.elapsed,0)/1000;
 return{label,frames:frames.length,seconds,fps:seconds?frames.length/seconds:0,interval:stat(values('elapsed')),mainThread:stat(values('cpu')),
  mainThreadPercent:seconds?frames.reduce((n,f)=>n+f.cpu,0)/(seconds*10):0,gpu:stat(g.map(f=>f.ms)),gpuSamples:g.length,
  over50ms:frames.filter(f=>f.elapsed>50).length,over100ms:frames.filter(f=>f.elapsed>100).length,
  phases:Object.fromEntries(['world','editing','population','environment','people','prepareNext','render'].map(n=>[n,stat(frames.map(f=>f.cost[n]||0))])),
  drawCalls:stat(values('draws')),triangles:stat(values('triangles')),levels:[...new Set(frames.map(f=>f.level))],cuts:groups,
  maxCacheBytes:Math.max(0,...snap.map(s=>s.quality.cache.bytes)),maxProxyBytes:Math.max(0,...snap.map(s=>s.resources.cinemaBytes)),
  maxPeople:Math.max(0,...snap.map(s=>s.people)),heldFrames:frames.filter(f=>f.held).length};
}
try{
 const context=await browser.newContext(profile==='phone'?{...devices['iPhone 13'],reducedMotion:'no-preference'}:{viewport:{width:1680,height:1050},deviceScaleFactor:2,reducedMotion:'no-preference'});
 await blockPreviewTelemetry(context);
 await context.addInitScript(()=>{window.__perfLongTasks=[];try{new PerformanceObserver(list=>{for(const e of list.getEntries())window.__perfLongTasks.push({start:e.startTime,ms:e.duration});}).observe({type:'longtask',buffered:true});}catch{/* WebKit does not expose long tasks. */}});
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:crowdCount,stores:[]}}));
 await context.route('**/kaubamaja3d/atrium/mall-renderer.js',async r=>{
  let body=await readFile('public/kaubamaja3d/atrium/mall-renderer.js','utf8');
  // Diagnostic A/B variant only. The application's source remains unchanged.
  if(variant==='pin-next'){
   for(const [from,to]of[
    ['const cache=new Map()','let reviewPin=null;const cache=new Map()'],
    ['if(shot?.cinema){cinema.request(shot)','if(shot?.cinema){if(replace)reviewPin=shot;cinema.request(shot)'],
    ['...paired,...cinemaSources(current)','...paired,...(reviewPin?cinemaSources(reviewPin).map(s=>cache.get(sourceKey(s))?.target):[]),...cinemaSources(current)'],
   ]){if(!body.includes(from))throw Error('Diagnostic patch no longer matches: '+from);body=body.replace(from,to);}
  }
  body=body.replace('return{renderer,architecture','return{__perfCinema:cinema,__perfState:()=>({pending:pending?{id:pending.shot.id,tile:pending.tile}:null,bakes:bakeCount,held:!!held}),renderer,architecture');
  await r.fulfill({contentType:'text/javascript',body});
 });
 await context.route('**/kaubamaja3d/atrium/mall.js',async r=>{
  let body=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
  body=body.replace('const frameStarted=performance.now();','const frameStarted=performance.now();window.__mallPerf.begin(now,elapsed,dt);');
  body=body.replace('doors?.update(simulation,paused?0:dt,time);',"window.__mallPerf.measure('environment',()=>doors?.update(simulation,paused?0:dt,time));");
  body=body.replace('people.draw([...actors,...staff],time);',"window.__mallPerf.measure('people',()=>people.draw([...actors,...staff],time));");
  body=body.replace('frames++;if(now-fpsStart>2000)','window.__mallPerf.end();frames++;if(now-fpsStart>2000)');
  await r.fulfill({contentType:'text/javascript',body:body+hook});
 });
 page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
 if(profile!=='phone'){
  cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
  if(variant==='baseline'){await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:1000});await cdp.send('Profiler.start');}
  const system=await browser.newBrowserCDPSession();report.system=await system.send('SystemInfo.getInfo');await system.detach();
 }
 const began=performance.now();await page.goto(origin+'/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});report.readyMs=performance.now()-began;
 frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));await frame.waitForFunction(()=>window.__mallPerf);
 console.log(JSON.stringify({profile,readyMs:report.readyMs}));
 const sample=async(label,seconds,action)=>{
  const start=await frame.evaluate(label=>__mallPerf.beginPhase(label),label),metricsBefore=cdp?await cdp.send('Performance.getMetrics'):null;
  const startClock=performance.now();if(action)await action();const remaining=Math.max(0,seconds*1000-(performance.now()-startClock));
  if(remaining)await page.waitForTimeout(remaining);
  const end=await frame.evaluate(()=>__mallPerf.endPhase()),metricsAfter=cdp?await cdp.send('Performance.getMetrics'):null;
  const data=await frame.evaluate(()=>__mallPerf.read()),summary=summarize(data,label);report.phases.push({...summary,start,end,metricsBefore,metricsAfter});
  await writeFile(out+'/measurements.json',JSON.stringify(data));await writeFile(out+'/summary.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify({profile,label,fps:summary.fps,p95:summary.interval.p95,cpuP95:summary.mainThread.p95,levels:summary.levels,cuts:summary.cuts.length}));
 };
 await frame.evaluate(()=>__mallPerf.fixed('overview'));await sample('embedded-overview',variant==='baseline'?12:3);
 if(cdp&&variant==='baseline'){const cpu=await cdp.send('Profiler.stop');await writeFile(out+'/startup.cpuprofile',JSON.stringify(cpu.profile));}
 await sample('enter-fullscreen',10,async()=>{await page.locator('.directory-mall').hover();await page.locator('.directory-mall__fullscreen').click();await page.locator('.directory-mall[data-fullscreen=true]').waitFor();});
 await frame.evaluate(()=>__mallPerf.fixed('overview'));await sample('fullscreen-overview',variant==='baseline'?12:3);
 await sample('automatic-tour',Number(process.env.PERF_TOUR_SECONDS)||(profile==='phone'?85:variant==='pin-next'?95:170),async()=>frame.evaluate(()=>__mallPerf.tour()));
 if(profile!=='phone'&&variant==='baseline'){
  await sample('prepare-cafe',15,async()=>frame.evaluate(()=>__mallPerf.ready('scenery:cafe-atrium')));
  await sample('cafe-steady',10);
  crowdCount=24;await frame.evaluate(()=>__mallPerf.tour());await sample('visitors-24',55);
 }
 if(profile!=='phone'){
  await page.evaluate(()=>document.exitFullscreen());
  await page.locator('.directory-mall:not([data-fullscreen=true])').waitFor();
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await frame.waitForFunction(()=>!window.__atrium.state.active);
  const before=await frame.evaluate(()=>({frames:__atrium.state.renderedFrames,state:__mallPerf.snapshot()}));
  await page.waitForTimeout(3000);const after=await frame.evaluate(()=>({frames:__atrium.state.renderedFrames,state:__mallPerf.snapshot()}));
  report.hidden={method:'actual page scroll below scene',before,after};
 }
 const data=await frame.evaluate(()=>__mallPerf.read());report.renderer=data.renderer;report.timerAvailable=data.timerAvailable;
 await writeFile(out+'/measurements.json',JSON.stringify(data));
 await page.screenshot({path:out+'/final.png'});report.completed=true;
}catch(error){report.failure=error.message;throw error;}
finally{await writeFile(out+'/summary.json',JSON.stringify(report,null,2));await browser.close();}
