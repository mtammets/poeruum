/* global window, document, __totemCheck, __atrium, __poster */
import {chromium,webkit,devices} from '@playwright/test';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const profile=process.env.TOTEM_PROFILE||'desktop',origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
const out=`output/mall-totems/${profile}`;await mkdir(out,{recursive:true});
const profiles={desktop:{engine:chromium,launch:{channel:'chrome'},options:{viewport:{width:1680,height:1050}}},phone:{engine:webkit,launch:{},options:devices['iPhone 13']},tablet:{engine:webkit,launch:{},options:devices['iPad Pro 11']}};
const config=profiles[profile],browser=await config.engine.launch({headless:true,...config.launch});
const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
const hook=`window.__totemCheck={
 async shot(id,back=false){manual=true;stage.cancelPreload();let shot;
  if(id==='wide')shot=sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:tree');
  else{const t=layout.totems.find(t=>t.id===id),a=t.angle+(back?Math.PI:0);shot={id:'review-totem:'+id+':'+back,x:t.x,z:t.z,height:1.94,offset:[(Math.sin(a)*3.8+Math.cos(a))*2,.76,(Math.cos(a)*3.8-Math.sin(a))*2],perspective:true,fov:36,motion:{zoom:1}};}
  await stage.prime(shot);stage.setShot(shot);return shot.id;
 },
 inspect(){const meshes=stage.life.children.filter(m=>m.name==='LED totem screens'),m=meshes[0];return{state:__atrium.state,totems:__atrium.totems,meshes:meshes.length,uv:Array.from(m.geometry.attributes.uv.array)};}
};`;
const report={profile,errors:[],captures:[]};
try{
 const context=await browser.newContext(config.options);
 await context.route('**/rest/v1/rpc/get_directory_presentation',r=>r.fulfill({json:{view:'3d',revision:0}}));
 await context.route('**/rest/v1/rpc/get_directory_campaign_v2',r=>r.fulfill({json:{theme:'christmas',mode:'off',revision:2,serverNow:new Date().toISOString()}}));
 await context.route('**/functions/v1/**',r=>r.fulfill({json:{ok:true}}));
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 await context.route('**/api/mall/radio',r=>r.fulfill({json:{version:1,state:'unavailable',observedAt:null,serverNow:new Date().toISOString()}}));
 await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))report.errors.push(m.text());});
 await page.goto(origin+'/?theme=default&mall=3d');await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:90000});
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));await frame.waitForFunction(()=>window.__totemCheck);
 report.initial=await frame.evaluate(()=>__totemCheck.inspect());
 assert.equal(report.initial.meshes,1);assert.equal(report.initial.totems.faces,8);assert.equal(report.initial.totems.drawCalls,1);
 for(let i=0;i<64;i+=8)assert.deepEqual(report.initial.uv.slice(i,i+8),[0,1,1,1,0,0,1,0]);
 for(const id of profile==='desktop'?['west','east','entrance-west','entrance-east','wide']:['west','wide']){
  const shot=await frame.evaluate(id=>__totemCheck.shot(id),id);
  await frame.waitForFunction(shot=>__atrium.state.shot===shot&&!__atrium.state.preparingShot&&!__atrium.state.quality.replacingView,shot,{timeout:60000});
  for(const campaign of ['room','open']){
   await frame.waitForFunction(c=>__atrium.totems.campaign===c&&!__atrium.totems.transitioning,campaign,{timeout:20000});
   const name=`${id}-${campaign}.png`;await page.locator('.directory-mall').screenshot({path:out+'/'+name});report.captures.push(name);console.log(JSON.stringify({profile,capture:name}));
  }
 }
 await frame.waitForFunction(()=>!__atrium.state.prefetchingShot&&!__atrium.state.preparingShot);
 report.before=await frame.evaluate(()=>__totemCheck.inspect());
 report.cycle=await frame.evaluate(()=>new Promise(resolve=>{const values=[],end=performance.now()+14500;function sample(){values.push({t:__atrium.totems,bakes:__atrium.state.bakeCount});if(performance.now()>=end)resolve(values);else setTimeout(sample,100);}sample();}));
 const versions=report.before.totems.textureVersions;
 for(const {t,bakes} of report.cycle){assert.deepEqual(t.textureVersions,versions,'animation uploads a texture');assert.equal(bakes,report.before.state.bakeCount,'animation rebakes the static mall');assert.equal(t.address,'POERUUM.EE');}
 assert.deepEqual(new Set(report.cycle.map(s=>s.t.message)),new Set(['RUUM ON SINU','AVA OMA']));
 assert.ok(report.cycle.some(s=>s.t.transitioning));
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(200);
 report.reduced=await frame.evaluate(()=>__atrium.totems);assert.equal(report.reduced.reducedMotion,true);assert.equal(report.reduced.transitioning,false);assert.equal(report.reduced.motion.visibility,1);assert.equal(report.reduced.motion.reveal,1);
 await page.emulateMedia({reducedMotion:'no-preference'});
 // Isolated, full-resolution render of the real material: verify colour,
 // stationary address, both messages, ink bounds and WebGL shader compilation.
 const poster=await context.newPage();
 await poster.route('**/atrium/totem-check.html',r=>r.fulfill({contentType:'text/html',body:`<!doctype html><style>@font-face{font-family:Archivo;src:url('../fonts/archivo-latin.woff2');font-weight:100 900}body{margin:0}</style>`}));
 await poster.goto(origin+'/kaubamaja3d/atrium/totem-check.html');
 await poster.waitForFunction(()=>document.fonts.status==='loaded');
 report.poster=await poster.evaluate(async()=>{
  const T=await import('./../vendor/three.module.min.js');
  const {createTotemArtwork,totemMotion}=await import('./totem-campaign.js');const {createTotemMaterial}=await import('./totem-material.js');
  const art=await createTotemArtwork({width:512}),surface=createTotemMaterial(art),renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
  renderer.setSize(512,1049);renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-.5,.5,.5,-.5,.1,10);camera.position.z=1;
  scene.add(new T.Mesh(new T.PlaneGeometry(1,1),surface.material));
  document.body.replaceChildren(renderer.domElement);document.body.style.cssText='margin:0;background:#eeefea';
  const gl=renderer.getContext();
  const ink=art.messages.getContext('2d').getImageData(0,0,512,1049).data;let addressPixel;
  for(let y=900;y<1000&&!addressPixel;y++)for(let x=50;x<462;x++)if(ink[(y*512+x)*4+2]===255){addressPixel=[x,y];break;}
  const pixel=(x,y)=>{const a=new Uint8Array(4);gl.readPixels(x,1048-y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,a);return[...a];};
  const render=t=>{surface.update(totemMotion(t));renderer.render(scene,camera);};
  const samples=[];for(const t of[0,.25,2,6.8,7.25,9]){render(t);samples.push({t,green:pixel(68,96),yellow:pixel(102,141),address:pixel(...addressPixel),corner:pixel(54,87),beside:pixel(54,80),error:gl.getError()});}
  window.__poster={render,surface};render(2);return{layout:art.layout,samples,versions:surface.textures.map(t=>t.version)};
 });
 for(const m of report.poster.layout.messages)for(const line of m){assert.ok(line.x>=50&&line.x+line.width<462);assert.ok(line.y>=1049*.24&&line.y+line.height<=1049*.66);}
 assert.ok(report.poster.layout.address.x+report.poster.layout.address.width<462);
 for(const s of report.poster.samples){assert.equal(s.error,0);assert.ok(s.corner.slice(0,3).every((n,i)=>Math.abs(n-s.beside[i])<=2),'logo has a rectangular background fringe');assert.deepEqual(s.address,[24,61,48,255],'address fades or moves');assert.deepEqual(s.green,[38,95,67,255],'brand green changed in GPU colour conversion');}
 const complete=report.poster.samples.find(s=>s.t===2);assert.deepEqual(complete.yellow,[229,242,90,255],'brand yellow changed in GPU colour conversion');
 for(const [name,time] of[['room',2],['open',9],['transition',7.25]]){await poster.evaluate(t=>__poster.render(t),time);await poster.locator('canvas').screenshot({path:out+'/poster-'+name+'.png'});}
 await poster.close();assert.deepEqual(report.errors,[]);
 report.passed=true;await writeFile(out+'/verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,profile,faces:8,textureVersions:versions,errors:report.errors}));
}finally{await browser.close();}
