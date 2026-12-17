/* global window, document, __adapt, __atrium */
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const out='output/mall-smoothness-20261216/adaptation';await mkdir(out,{recursive:true});
const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
const hook=`
window.__adapt={stage,
 async start(){manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();
  const shots=sceneryShots(layout,stage.aspect);this.current=shots.find(s=>s.id==='scenery:building');this.next=shots.find(s=>s.id==='scenery:forecourt');
  await stage.prime(this.current);stage.commitShot(this.current);paused=false;},
 snapshot(){return{...stage.diagnostics,shot:stage.shot.id,ready:stage.hasShot(this.current),nextReady:stage.hasShot(this.next)};},
 step(){window.__adaptPolicy.failure();},
 restore(){return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Renderer did not recover')),60000);
  stage.renderer.domElement.addEventListener('mall:renderer-ready',()=>{clearTimeout(timer);resolve();},{once:true});
  stage.renderer.forceContextLoss();setTimeout(()=>stage.renderer.forceContextRestore(),150);
 });},
 async artwork(){
  const T=await import('../vendor/three.module.min.js'),{loadArtworkTexture}=await import('./mall-media.js');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d');
  for(const [color,x,y]of[['#ff0000',0,0],['#00ff00',32,0],['#0000ff',0,32],['#ffffff',32,32]]){ctx.fillStyle=color;ctx.fillRect(x,y,32,32);}
  const r=stage.renderer,target=new T.WebGLRenderTarget(16,16,{depthBuffer:false}),scene=new T.Scene(),camera=new T.Camera();
  const material=new T.ShaderMaterial({uniforms:{picture:{value:null}},toneMapped:false,
   vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:'uniform sampler2D picture;varying vec2 uv0;void main(){gl_FragColor=texture2D(picture,uv0);}'});
  const geometry=new T.PlaneGeometry(2,2);scene.add(new T.Mesh(geometry,material));
  const wasPaused=paused;paused=true;const originalBitmap=window.createImageBitmap,results=[];
  try{
   for(const [name,scale,fallback]of[['original',1,false],['bitmap',.5,false],['canvas',.5,true]]){
    if(fallback)window.createImageBitmap=undefined;
    const texture=await loadArtworkTexture(canvas.toDataURL(),scale);material.uniforms.picture.value=texture;
    const previous=r.getRenderTarget();r.setRenderTarget(target);r.clear();r.render(scene,camera);
    const pixels=new Uint8Array(16*16*4),read=r.readRenderTargetPixelsAsync(target,0,0,16,16,pixels);r.setRenderTarget(previous);await read;
    results.push({name,width:texture.image.width,height:texture.image.height,samples:[[3,3],[12,3],[3,12],[12,12]].map(([x,y])=>Array.from(pixels.slice((y*16+x)*4,(y*16+x)*4+4)))});texture.dispose();
   }
  }finally{window.createImageBitmap=originalBitmap;paused=wasPaused;target.dispose();material.dispose();geometry.dispose();}
  return results;
 }
};`;
const browser=await chromium.launch({headless:true,channel:'chrome'}),report={localOnly:true,errors:[],steps:[]};
try{
 const context=await browser.newContext({viewport:{width:1680,height:1050},deviceScaleFactor:2,reducedMotion:'no-preference'});
 await context.addInitScript(()=>{
  window.__startupTasks=[];
  const observer=new window.PerformanceObserver(list=>{for(const entry of list.getEntries())window.__startupTasks.push({start:entry.startTime,duration:entry.duration});});
  observer.observe({entryTypes:['longtask']});window.__startupObserver=observer;
 });
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source.replace('quality:createWebQuality()','quality:(window.__adaptPolicy=createWebQuality())')+hook}));
 const page=await context.newPage();page.setDefaultTimeout(90000);page.on('pageerror',e=>report.errors.push(e.message));
 const profiler=process.env.PROFILE_STARTUP?await context.newCDPSession(page):null;
 if(profiler){await profiler.send('Profiler.enable');await profiler.send('Profiler.start');}
 await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d');await page.locator('.directory-mall[data-state=ready]').waitFor();
 if(profiler){const {profile}=await profiler.send('Profiler.stop');await writeFile(out+'/startup.cpuprofile',JSON.stringify(profile));}
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));await frame.waitForFunction(()=>window.__adapt);
 report.startupTasks=await frame.evaluate(()=>{window.__startupObserver.disconnect();return window.__startupTasks;});
 await page.locator('.directory-mall__fullscreen').click();await page.locator('.directory-mall[data-fullscreen=true]').waitFor();
 await frame.evaluate(()=>__adapt.start());await page.waitForTimeout(100);
 let previous=await frame.evaluate(()=>__adapt.snapshot());
 await frame.evaluate(()=>__adapt.stage.preload(__adapt.next,true));
 for(let i=0;i<4;i++){
  await frame.evaluate(()=>__adapt.step());await page.waitForTimeout(150);
  const current=await frame.evaluate(()=>__adapt.snapshot());
  assert.equal(current.quality.level,previous.quality.level-1);
  assert.equal(current.shot,previous.shot);assert.ok(current.ready);assert.equal(current.quality.replacingView,false);
  assert.ok(current.cinema.age>previous.cinema.age,'Lower pixel density must not restart the moving shot');
  assert.equal(current.cinema.vertices,previous.cinema.vertices,'Ready geometry survives a density change');
  assert.ok(current.resolution[0]*current.resolution[1]<=current.quality.pixels);
  assert.ok(current.quality.cache.bytes<=current.quality.cache.budget);
  report.steps.push({level:current.quality.level,age:current.cinema.age,resolution:current.resolution,ready:current.ready,replacingView:current.quality.replacingView});previous=current;
 }
 await frame.waitForFunction(()=>__adapt.snapshot().nextReady);
 assert.equal(await frame.evaluate(()=>__adapt.stage.commitShot(__adapt.next)),true);
 report.pendingEditCompleted=true;
 // The async depth path must also recover when the GPU context disappears.
 await frame.evaluate(()=>{__adapt.stage.preload(__adapt.current,true);return __adapt.restore();});
 await frame.waitForFunction(()=>__atrium.state.ready&&__atrium.state.shot==='scenery:forecourt'&&__atrium.state.cinema?.age>0&&__atrium.state.cachedShots>0);
 await page.locator('.directory-mall[data-state=ready]').waitFor();report.contextRecovered=true;
 report.artwork=await frame.evaluate(()=>__adapt.artwork());
 const expected=[[0,0,255,255],[255,255,255,255],[255,0,0,255],[0,255,0,255]];
 for(const r of report.artwork){assert.deepEqual(r.samples,expected,`${r.name} texture orientation and color`);assert.equal(r.width,r.name==='original'?64:32);}
 await page.evaluate(()=>document.exitFullscreen());await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
 await frame.waitForFunction(()=>!__atrium.state.active);const before=await frame.evaluate(()=>__atrium.state.renderedFrames);
 await page.waitForTimeout(1000);assert.equal(await frame.evaluate(()=>__atrium.state.renderedFrames),before);report.hiddenFrames=0;
 assert.deepEqual(report.errors,[]);report.passed=true;console.log(JSON.stringify(report));
}catch(error){report.failure=error.message;throw error;}
finally{await writeFile(out+'/verification.json',JSON.stringify(report,null,2));await browser.close();}
