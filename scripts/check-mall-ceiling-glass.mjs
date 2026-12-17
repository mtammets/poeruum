/* global document */
import assert from 'node:assert/strict';

// Render the real ceiling shader and roof frame against two known backgrounds.
// This catches opaque pictures and pictures painted over structural mullions.
export async function checkCeilingGlass(context,origin){
  const page=await context.newPage();
  await page.route('**/__ceiling_glass_check',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Ceiling glass verification</title>'}));
  try{
    await page.goto(origin+'/__ceiling_glass_check');
    const result=await page.evaluate(async()=>{
      const T=await import('/kaubamaja3d/vendor/three.module.min.js');
      const {createCeiling}=await import('/kaubamaja3d/atrium/mall-ceiling.js');
      const {buildMallRoof}=await import('/kaubamaja3d/atrium/mall-upper-architecture.js');
      const layout={upper:{shell:{rectangles:[{x0:-4.8,x1:4.8,z0:-4.8,z1:4.8}],walls:[]}},entrance:{z:4.8}};
      const renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(512,512);renderer.autoClear=false;document.body.append(renderer.domElement);
      const architecture=new T.Scene(),life=new T.Scene(),camera=new T.OrthographicCamera(-4.8,4.8,4.8,-4.8,.1,100);
      camera.position.set(0,7.5,0);camera.up.set(0,0,-1);camera.lookAt(0,12,0);camera.updateMatrixWorld();
      const frameMaterial=new T.MeshBasicMaterial({color:'#11261b'});
      const roof=buildMallRoof(layout,{box(x,y,z,w,h,d){const box=new T.Mesh(new T.BoxGeometry(w,h,d),frameMaterial);box.position.set(x,y,z);architecture.add(box);},glassPanel(){}});
      const ceiling=createCeiling({life,camera,shot:{space:'interior'}},layout);ceiling.setPlayback(false);
      const gl=renderer.getContext();
      const pane=roof.panes.reduce((best,p)=>(p.x1-p.x0)*(p.z1-p.z0)>(best.x1-best.x0)*(best.z1-best.z0)?p:best);
      const frame=roof.frames.filter(f=>Math.abs((f.x0+f.x1)/2)<4.4&&Math.abs((f.z0+f.z1)/2)<4.4).sort((a,b)=>Math.hypot(a.x0+a.x1,a.z0+a.z1)-Math.hypot(b.x0+b.x1,b.z0+b.z1))[0];
      const project=(x,z)=>{const v=new T.Vector3(x,roof.glassHeight-.005,z).project(camera);return[Math.floor((v.x+1)*256),Math.floor((v.y+1)*256)];};
      const panePixel=project((pane.x0+pane.x1)/2,(pane.z0+pane.z1)/2),framePixel=project((frame.x0+frame.x1)/2,(frame.z0+frame.z1)/2);
      function pixel(x,y){const bytes=new Uint8Array(4);gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return [...bytes].slice(0,3);}
      function render(color){renderer.setClearColor(color,1);renderer.clear();renderer.render(architecture,camera);renderer.render(life,camera);return{pane:pixel(...panePixel),frame:pixel(...framePixel)};}
      const modes=[];
      for(const mode of ['off','wood','coffers','sky','sunset']){
        ceiling.setMode(mode);ceiling.update(0);const dark=render('#000000'),bright=render('#ffffff');
        let maxInteriorStep=0;
        if(mode==='coffers')for(const axis of['x','z']){
          let previous;
          for(let i=0;i<128;i++){
            const t=.04+.92*i/127,x=axis==='x'?pane.x0+(pane.x1-pane.x0)*t:(pane.x0+pane.x1)/2,z=axis==='z'?pane.z0+(pane.z1-pane.z0)*t:(pane.z0+pane.z1)/2;
            const rgb=pixel(...project(x,z));if(previous)maxInteriorStep=Math.max(maxInteriorStep,...rgb.map((v,j)=>Math.abs(v-previous[j])));previous=rgb;
          }
        }
        modes.push({mode,dark,bright,panePixel,framePixel,maxInteriorStep,glError:gl.getError(),backgroundTransmission:bright.pane.map((v,i)=>(v-dark.pane[i])/255)});
      }
      ceiling.dispose();architecture.children.forEach(o=>o.geometry.dispose());frameMaterial.dispose();renderer.dispose();renderer.forceContextLoss();
      return modes;
    });
    for(const sample of result){
      assert.equal(sample.glError,0,'ceiling shader must render without GPU errors');
      if(sample.mode==='coffers')assert.ok(sample.maxInteriorStep<=3,'a smooth bay must not contain a second sharp frame grid');
      assert.ok(sample.backgroundTransmission.every(v=>v>=.5),sample.mode+' must continuously transmit at least half the background at normal viewing distances');
      assert.deepEqual(sample.dark.frame,result[0].dark.frame,sample.mode+' must not paint over the roof frame');
      assert.deepEqual(sample.bright.frame,result[0].dark.frame,sample.mode+' roof frame must remain opaque');
      if(sample.mode!=='off')assert.ok(sample.backgroundTransmission.some(v=>v<.9),sample.mode+' LED image must remain visible');
    }
    return result;
  }finally{await page.close();}
}
