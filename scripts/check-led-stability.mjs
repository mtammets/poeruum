/* global document */
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const page=await browser.newPage();
  await page.route('**/led-stability.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
  await page.goto(origin+'/led-stability.html');
  const result=await page.evaluate(async()=>{
    const T=await import('/kaubamaja3d/vendor/three.module.min.js');
    const {LED_SAMPLING_GLSL}=await import('/kaubamaja3d/atrium/led-sampling.js');
    const size=128,renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(size,size);
    document.body.append(renderer.domElement);
    const target=new T.WebGLRenderTarget(size,size),scene=new T.Scene(),camera=new T.Camera();
    const old=`float ledCoverage(vec2 uv,vec2 pitch){
      vec2 cell=fract(uv*pitch)-.5;float radius=length(cell);
      float mask=1.-smoothstep(.38-fwidth(radius),.38+fwidth(radius),radius);
      return mix(.50,mask,clamp(1.-fwidth(uv.x)*pitch.x,0.,1.));
    }`;
    const geometry=new T.PlaneGeometry(2,2),quad=new T.Mesh(geometry);scene.add(quad);
    function measure(code,span,angle){
      const uniforms={pitch:{value:new T.Vector2(...span.map(v=>v*size))},phase:{value:new T.Vector2()},angle:{value:angle}};
      const material=new T.ShaderMaterial({uniforms,toneMapped:false,
        vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:`varying vec2 vUv;uniform vec2 pitch;uniform vec2 phase;uniform float angle;
          vec4 sampleLedFilm(vec2 uv){return vec4(uv,0.,1.);}
          ${code}
          void main(){float a=cos(angle),b=sin(angle);vec2 uv=mat2(a,-b,b,a)*(vUv-.5)+.5+phase/pitch;
          gl_FragColor=vec4(vec3(ledCoverage(uv,pitch)),1.);}`});
      quad.material=material;const pixels=new Uint8Array(size*size*4),sum=new Float64Array(size*size),squares=new Float64Array(size*size),means=[];
      for(let f=0;f<60;f++){
        uniforms.phase.value.set(f/60,f*.73/60);renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
        let total=0;for(let i=0;i<sum.length;i++){const value=pixels[i*4]/255;sum[i]+=value;squares[i]+=value*value;total+=value;}means.push(total/sum.length);
      }
      const variance=sum.reduce((total,s,i)=>total+Math.max(0,squares[i]/60-(s/60)**2),0)/sum.length;
      material.dispose();return{temporalRms:Math.sqrt(variance),coverageMin:Math.min(...means),coverageMax:Math.max(...means)};
    }
    const cases=[{name:'distant',span:[.8,.8],angle:0},{name:'oblique-vertical',span:[.1,.8],angle:0},{name:'oblique-horizontal',span:[.8,.1],angle:0},{name:'diagonal',span:[.3,.3],angle:Math.PI/4}];
    const results=cases.map(c=>({name:c.name,before:measure(old,c.span,c.angle),after:measure(LED_SAMPLING_GLSL,c.span,c.angle)}));
    const close=measure(LED_SAMPLING_GLSL,[10/size,10/size],0);
    target.dispose();geometry.dispose();renderer.dispose();return{results,close};
  });
  for(const sample of result.results){
    assert.ok(sample.before.temporalRms>.005,sample.name+' reproduces moving-grid aliasing');
    assert.ok(sample.after.temporalRms<.001,sample.name+' distant LED coverage is temporally stable');
    assert.ok(sample.after.coverageMin>.44&&sample.after.coverageMax<.47,sample.name+' retains transparent area coverage');
  }
  assert.ok(result.close.temporalRms>.05,'resolved close-up dots remain visible');
  assert.ok(result.close.coverageMax-result.close.coverageMin<.015,'close-up brightness stays consistent');
  await mkdir('output/led-stability',{recursive:true});await writeFile('output/led-stability/gpu-verification.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify({passed:true,...result}));
}finally{await browser.close();}
