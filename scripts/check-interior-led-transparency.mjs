/* global document */
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {INTERIOR_SHOW_VERSION} from '../public/kaubamaja3d/atrium/interior-show-program.js';

const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
const out=process.env.SHOW_OUTPUT||'output/interior-emissive-led-20261216';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/led-transparency-check.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
 await page.goto(origin+'/led-transparency-check.html');
 const samples=await page.evaluate(async version=>{
  const T=await import('/kaubamaja3d/vendor/three.module.min.js');
  const {createInteriorShowMaterial}=await import('/kaubamaja3d/atrium/interior-show-material.js');
  const metadata=await fetch(`/kaubamaja3d/atrium/media/${version}/layout.json`).then(r=>r.json());
  const renderer=new T.WebGLRenderer({alpha:true,antialias:false,preserveDrawingBuffer:true});
  renderer.setSize(64,64,false);renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=2;
  const geometry=new T.PlaneGeometry(2,2),uv=geometry.attributes.uv,wall=[];
  for(let i=0;i<uv.count;i++)wall.push(uv.getX(i),0,3.6,0);
  geometry.setAttribute('wall',new T.Float32BufferAttribute(wall,4));
  const pixel=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);pixel.needsUpdate=true;
  const detail=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);detail.needsUpdate=true;
  const maps={rooms:pixel,detail,invitation:pixel,city:pixel,labels:pixel,logo:pixel},level={value:1};
  const material=createInteriorShowMaterial(metadata,maps,level);material.uniforms.controls.value.set(1,1,0,0);
  const mesh=new T.Mesh(geometry,material);scene.add(mesh);
  const capture=document.createElement('canvas');capture.width=capture.height=64;const ctx=capture.getContext('2d',{willReadFrequently:true});
  const render=()=>{renderer.render(scene,camera);ctx.clearRect(0,0,64,64);ctx.drawImage(renderer.domElement,0,0);return ctx.getImageData(0,0,64,64).data;};
  const results=[];
  for(const background of ['#020204','#58656b','#c5ced1']){
   scene.background=new T.Color(background);mesh.visible=false;const reference=render();mesh.visible=true;
   for(const [name,rgb] of [['black',[0,0,0]],['dark',[23,35,28]],['lit',[192,215,192]]]){
    pixel.image.data.set([...rgb,255]);pixel.needsUpdate=true;
    for(const fade of [0,.25,.5,.75,1]){
     level.value=fade;const actual=render();let min=Infinity,max=-Infinity,total=0,alphaDelta=0;
     for(let i=0;i<actual.length;i++){
      const difference=actual[i]-reference[i];
      if(i%4===3){alphaDelta=Math.max(alphaDelta,Math.abs(difference));continue;}
      min=Math.min(min,difference);max=Math.max(max,difference);total+=difference;
     }
     results.push({background,name,fade,min,max,mean:total/(64*64*3),alphaDelta});
    }
   }
  }
  geometry.dispose();material.dispose();pixel.dispose();detail.dispose();renderer.dispose();
  return results;
 },INTERIOR_SHOW_VERSION);
 assert.deepEqual(errors,[]);
 for(const s of samples){
  assert.ok(s.min>=-1,`LED content must not darken the scenery: ${JSON.stringify(s)}`);
  assert.equal(s.alphaDelta,0,'the scene remains opaque behind transparent LEDs');
  if(s.name==='black'||s.fade===0)assert.ok(s.max<=1&&s.min>=-1,'black pixels and a switched-off screen preserve the scenery');
 }
 for(const background of new Set(samples.map(s=>s.background))){
  for(const name of ['dark','lit']){
   const steps=samples.filter(s=>s.background===background&&s.name===name);
   for(let i=1;i<steps.length;i++)assert.ok(steps[i].mean>=steps[i-1].mean,'the final dissolve changes emitted light monotonically');
  }
  const dark=samples.find(s=>s.background===background&&s.name==='dark'&&s.fade===1);
  const lit=samples.find(s=>s.background===background&&s.name==='lit'&&s.fade===1);
  assert.ok(lit.mean>dark.mean*4,'lit detail is distinct while a dark background remains see-through');
 }
 await mkdir(out,{recursive:true});await writeFile(`${out}/transparency-verification.json`,JSON.stringify({passed:true,errors,samples},null,2));
 console.log(JSON.stringify({passed:true,renderedCases:samples.length,blackPreservesScenery:true,noBackgroundDarkening:true,fadeMonotonic:true}));
}finally{await browser.close();}
