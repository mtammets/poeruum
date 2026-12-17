/* global document */
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {chromium,webkit} from '@playwright/test';
const out='output/upper-glass-20261216';await mkdir(out,{recursive:true});
for(const engine of['chrome','webkit']){
 const browser=await(engine==='chrome'?chromium:webkit).launch({headless:true,...(engine==='chrome'?{channel:'chrome'}:{})}),report={engine,errors:[]};
 try{
  const page=await browser.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  await page.route('**/__upper_glass_optics',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Upper glass optics</title>'}));await page.goto('http://kaubamaja.localhost:5177/__upper_glass_optics');
  report.optics=await page.evaluate(async()=>{
   const T=await import('/kaubamaja3d/vendor/three.module.min.js'),{createExteriorGlass}=await import('/kaubamaja3d/atrium/mall-exterior-glass.js');
   const {makeBuildingLayout}=await import('/kaubamaja3d/atrium/mall-building.js'),{buildUpperLevel}=await import('/kaubamaja3d/atrium/mall-upper-level.js');
   const layout=makeBuildingLayout(await(await fetch('/kaubamaja3d/atrium/building-plan.json')).json(),[]),architecture=new T.Scene(),life=new T.Scene();
   const frameMaterial=new T.MeshBasicMaterial({color:'#265f43'});
   layout.upperLevel=buildUpperLevel(layout,{box(x,y,z,w,h,d,color,angleY=0,angleX=0){const box=new T.Mesh(new T.BoxGeometry(w,h,d),frameMaterial);box.position.set(x,y,z);box.rotation.set(angleX,angleY,0);architecture.add(box);},glassPanel(){}});
   const p=layout.upperLevel.panes.filter(p=>p.wall.axis==='x'&&p.wall.line===layout.entrance.z).sort((a,b)=>Math.abs(a.x)-Math.abs(b.x))[0];
   const camera=new T.OrthographicCamera(-(p.width+.8)/2,(p.width+.8)/2,(p.height+.8)/2,-(p.height+.8)/2,.1,100);
   // Sample only the chosen facade; opposite-wall posts must not replace the
   // black/white transmission target behind the glass under measurement.
   const pose=(x,z)=>{camera.position.set(x,p.y,z);camera.far=Math.hypot(x-p.x,z-p.z)+.25;camera.updateProjectionMatrix();camera.lookAt(p.x,p.y,p.z);camera.updateMatrixWorld();};pose(p.x,p.z+10);
   const renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(512,512);renderer.autoClear=false;document.body.append(renderer.domElement);
   const stage={life,camera,architecture,shot:{space:'exterior'}},glass=createExteriorGlass(stage,layout),mesh=life.getObjectByName('Upper exterior glazing'),gl=renderer.getContext();
   function pixel(x,y,z){const v=new T.Vector3(x,y,z).project(camera),bytes=new Uint8Array(4);gl.readPixels(Math.floor((v.x+1)*256),Math.floor((v.y+1)*256),1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return [...bytes].slice(0,3);}
   function render(color){renderer.setClearColor(color,1);renderer.clear();renderer.render(architecture,camera);renderer.render(life,camera);return{pane:pixel(p.x,p.y,p.z),frame:pixel(p.x-p.width/2-.03,p.y,p.z)};}
   glass.update(false);const off={dark:render('#000000'),bright:render('#ffffff')};glass.update();const on={dark:render('#000000'),bright:render('#ffffff')};
   pose(p.x+12,p.z+1.5);glass.update();const grazing={dark:render('#000000'),bright:render('#ffffff')};pose(p.x,p.z+10);
   const led=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:'#e5f25a',transparent:true,depthWrite:false}));led.position.set(p.x,p.y,p.z+.05);led.renderOrder=5;life.add(led);
   glass.update(false);const ledOff=render('#000000').pane;glass.update();const ledOn=render('#000000').pane;life.remove(led);led.geometry.dispose();led.material.dispose();
   stage.shot={space:'interior'};pose(p.x,p.z-4);glass.update();const inside=render('#ffffff'),insideState=glass.state;
   mesh.visible=true;const backface=render('#ffffff');
   const result={off,on,grazing,ledOff,ledOn,inside,insideState,backface,glError:gl.getError(),renderOrder:mesh.renderOrder,
    transmission:on.bright.pane.map((v,i)=>(v-on.dark.pane[i])/255),grazingTransmission:grazing.bright.pane.map((v,i)=>(v-grazing.dark.pane[i])/255)};
   const disposed=[];mesh.geometry.addEventListener('dispose',()=>disposed.push('geometry'));mesh.material.addEventListener('dispose',()=>disposed.push('material'));glass.dispose();result.disposal={disposed,remaining:life.children.length};
   architecture.children.forEach(o=>o.geometry.dispose());frameMaterial.dispose();renderer.dispose();renderer.forceContextLoss();return result;
  });
  const r=report.optics;
  assert.equal(r.glError,0);assert.deepEqual(r.off.dark.pane,[0,0,0]);assert.deepEqual(r.off.bright.pane,[255,255,255]);
  assert.ok(r.transmission.every(v=>v>.55&&v<.75),'the glass should be visible while transmitting the interior');
  assert.ok(r.grazingTransmission.every((v,i)=>v<r.transmission[i]-.1),'reflection should become stronger at a grazing angle');
  assert.deepEqual(r.on.dark.frame,r.off.dark.frame);assert.deepEqual(r.on.bright.frame,r.off.dark.frame);
  assert.ok(r.renderOrder<5);assert.deepEqual(r.ledOn,r.ledOff,'the glass layer must not cover the facade LED highlights');
  assert.equal(r.insideState.visible,false);assert.deepEqual(r.inside.pane,[255,255,255]);assert.deepEqual(r.backface.pane,[255,255,255]);
  assert.deepEqual(r.disposal,{disposed:['geometry','material'],remaining:0});assert.deepEqual(report.errors,[]);report.passed=true;
 }finally{await writeFile(`${out}/gpu-${engine}.json`,JSON.stringify(report,null,2));await browser.close();}
 console.log(engine+': upper glass transmission, angle-dependent reflection, frame and LED ordering, inside view and cleanup passed');
}
