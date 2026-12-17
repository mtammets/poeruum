/* global document, window */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,webkit} from '@playwright/test';

const out='output/roof-surface-20261216';
await mkdir(out,{recursive:true});
for(const engine of['chrome','webkit']){
 const browser=await(engine==='chrome'?chromium:webkit).launch({headless:true,...(engine==='chrome'?{channel:'chrome'}:{})});
 const report={engine,localOnly:true,errors:[]};
 try{
  const context=await browser.newContext(),page=await context.newPage();
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  await page.route('**/__roof_led_check',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Roof LED verification</title>'}));
  await page.goto('http://kaubamaja.localhost:5177/__roof_led_check');
  report.optics=await page.evaluate(async()=>{
   const T=await import('/kaubamaja3d/vendor/three.module.min.js');
   const {createRoofLed}=await import('/kaubamaja3d/atrium/mall-roof-led.js');
   const {buildMallRoof}=await import('/kaubamaja3d/atrium/mall-upper-architecture.js');
   const {makeBuildingLayout}=await import('/kaubamaja3d/atrium/mall-building.js');
   const building=await(await fetch('/kaubamaja3d/atrium/building-plan.json')).json();
   const layout=makeBuildingLayout(building,[]),architecture=new T.Scene(),life=new T.Scene();
   const renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(1024,1024);renderer.autoClear=false;document.body.append(renderer.domElement);
   const camera=new T.OrthographicCamera(-40,40,40,-40,.1,100);
   camera.position.set(0,40,-15);camera.up.set(0,0,-1);camera.lookAt(0,11,-15);camera.updateMatrixWorld();
   const frameMaterial=new T.MeshBasicMaterial({color:'#11261b'});
   const roof=buildMallRoof(layout,{box(x,y,z,w,h,d,color,angleY=0,angleX=0){
    const box=new T.Mesh(new T.BoxGeometry(w,h,d),frameMaterial);box.position.set(x,y,z);box.rotation.set(angleX,angleY,0);architecture.add(box);
   },glassPanel(){}});
   const stage={life,camera,shot:{space:'exterior'}},led=await createRoofLed(stage,layout),mesh=life.getObjectByName('Exterior roof LED');
   const gl=renderer.getContext();
   const pane=roof.panes.filter(p=>p.x1<-18.2).sort((a,b)=>(b.x1-b.x0)*(b.z1-b.z0)-(a.x1-a.x0)*(a.z1-a.z0))[0];
   const frame=roof.frames.filter(f=>f.depth>.3&&f.z0>-10).sort((a,b)=>Math.hypot(a.x0+a.x1,a.z0+a.z1)-Math.hypot(b.x0+b.x1,b.z0+b.z1))[0];
   const targets={pane:[(pane.x0+pane.x1)/2,(pane.z0+pane.z1)/2],frame:[(frame.x0+frame.x1)/2,(frame.z0+frame.z1)/2],cafe:[-9.8,-15.3]};
   function pixel(x,z){
    const p=new T.Vector3(x,led.state.height,z).project(camera),bytes=new Uint8Array(4);
    gl.readPixels(Math.floor((p.x+1)*512),Math.floor((p.y+1)*512),1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return [...bytes].slice(0,3);
   }
   function render(color){renderer.setClearColor(color,1);renderer.clear();renderer.render(architecture,camera);renderer.render(life,camera);return Object.fromEntries(Object.entries(targets).map(([name,p])=>[name,pixel(...p)]));}
   led.setPlayback(false);led.setEnabled(false);led.update(0);const off={dark:render('#000000'),bright:render('#ffffff')};
   led.setEnabled(true);led.update(0);const on={dark:render('#000000'),bright:render('#ffffff')},initial=led.state,textureVersion=mesh.material.uniforms.artwork.value.version;
   led.setPlayback(true);for(let i=0;i<120;i++)led.update(.1);
   const animated={pixels:render('#000000'),state:led.state,textureVersion:mesh.material.uniforms.artwork.value.version};
   const marker=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:'#ff0000'}));marker.rotation.x=-Math.PI/2;marker.renderOrder=10;life.add(marker);
   marker.position.set(targets.pane[0],8,targets.pane[1]);const behind=render('#000000').pane;
   marker.position.y=14;const above=render('#000000').pane;life.remove(marker);marker.geometry.dispose();marker.material.dispose();
   window.__roofGpu={led,stage,mesh,renderer,render,architecture,frameMaterial};
   return{off,on,animated,initial,textureVersion,targets,behind,above,glError:gl.getError(),transmission:on.bright.pane.map((v,i)=>(v-on.dark.pane[i])/255),cafeTransmission:on.bright.cafe.map((v,i)=>(v-on.dark.cafe[i])/255)};
  });
  const optics=report.optics;
  assert.equal(optics.glError,0);
  assert.deepEqual(optics.off.dark.pane,[0,0,0]);assert.deepEqual(optics.off.bright.pane,[255,255,255]);
  assert.ok(optics.transmission.every(v=>v===0),'main roof must be completely opaque');
  assert.deepEqual(optics.behind,optics.on.dark.pane,'the roof must occlude moving objects underneath');assert.deepEqual(optics.above,[255,0,0],'objects above the roof remain visible');
  assert.deepEqual(optics.on.dark.frame,optics.off.dark.frame,'LED must not paint over a roof beam');
  assert.deepEqual(optics.on.bright.frame,optics.off.dark.frame,'roof beam must stay opaque');
  assert.ok(optics.cafeTransmission.every(v=>v>.3&&v<.8),'the cafe must look glazed while remaining translucent');
  assert.deepEqual(optics.animated.pixels.pane,optics.on.dark.pane,'a stationary roof must not drift like animated lighting');
  assert.equal(optics.initial.animated,false);assert.equal(optics.animated.textureVersion,optics.textureVersion,'a roof surface must not upload new canvas frames');
  report.playback=await page.evaluate(()=>{
   const {led,stage,mesh,render}=window.__roofGpu,states={before:led.state};
   led.setPlayback(false);led.update(.1);states.paused=led.state;
   led.setPlayback(true);stage.shot={space:'interior'};led.update(.1);states.interior=led.state;
   stage.shot={space:'exterior'};stage.camera.position.set(0,7.5,-15);stage.camera.lookAt(0,12,-15);stage.camera.updateMatrixWorld();led.update(.1);states.below=led.state;
   // Force visibility to check actual triangle winding, independent of the gate.
   mesh.visible=true;const underside=render('#ffffff');states.underside=underside.pane;states.cafeUnderside=underside.cafe;
   stage.camera.position.set(5000,40,0);stage.camera.lookAt(5010,40,0);stage.camera.updateMatrixWorld();led.update(.1);states.offscreen=led.state;
   stage.camera.position.set(0,40,-15);stage.camera.lookAt(0,11,-15);stage.camera.updateMatrixWorld();
   Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});led.update(.1);states.hidden=led.state;delete document.hidden;
   led.setEnabled(false);led.update(.1);states.disabled=led.state;led.setEnabled(true);led.update(.1);states.resumed=led.state;
   return states;
  });
  for(const name of['paused','interior','below','offscreen','hidden','disabled'])assert.equal(report.playback[name].seconds,report.playback.before.seconds,name+' must freeze the roof animation');
  for(const name of['interior','below','offscreen','disabled'])assert.equal(report.playback[name].visible,false,name+' must hide the roof LED');
  assert.deepEqual(report.playback.underside,[255,255,255],'roof artwork must not be drawn from below');
  assert.deepEqual(report.playback.cafeUnderside,[255,255,255],'cafe glass imitation must not be drawn from inside');
  assert.equal(report.playback.resumed.visible,true);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  report.reduced=await page.evaluate(()=>{const {led}=window.__roofGpu;led.update(.1);return led.state;});
  assert.equal(report.reduced.seconds,0);assert.equal(report.reduced.playing,false);
  report.disposal=await page.evaluate(()=>{
   const {led,stage,mesh,renderer,architecture,frameMaterial}=window.__roofGpu,disposed=[];
   for(const [name,resource]of Object.entries({geometry:mesh.geometry,material:mesh.material,texture:mesh.material.uniforms.artwork.value}))resource.addEventListener('dispose',()=>disposed.push(name));
   led.dispose();const remaining=stage.life.children.length;
   architecture.children.forEach(o=>o.geometry.dispose());frameMaterial.dispose();renderer.dispose();renderer.forceContextLoss();
   return{disposed,remaining};
  });
  assert.deepEqual(report.disposal.disposed,['geometry','material','texture']);assert.equal(report.disposal.remaining,0);assert.deepEqual(report.errors,[]);
  report.passed=true;
 }finally{await writeFile(`${out}/gpu-${engine}.json`,JSON.stringify(report,null,2));await browser.close();}
 console.log(`${engine}: opaque roof, occlusion, translucent cafe glass, outward faces, stationary material and disposal passed`);
}
