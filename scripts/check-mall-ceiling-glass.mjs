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
      buildMallRoof(layout,{box(x,y,z,w,h,d){const box=new T.Mesh(new T.BoxGeometry(w,h,d),frameMaterial);box.position.set(x,y,z);architecture.add(box);},glassPanel(){}});
      const ceiling=createCeiling({life,camera,shot:{space:'interior'}},layout);ceiling.setPlayback(false);
      const gl=renderer.getContext();
      function pixel(x,y){const bytes=new Uint8Array(4);gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return [...bytes].slice(0,3);}
      function render(color){renderer.setClearColor(color,1);renderer.clear();renderer.render(architecture,camera);renderer.render(life,camera);return{pane:pixel(362,362),frame:pixel(256,362)};}
      const modes=[];
      for(const mode of ['off','wood','coffers','sky','sunset']){
        ceiling.setMode(mode);ceiling.update(0);const dark=render('#000000'),bright=render('#ffffff');
        modes.push({mode,dark,bright,backgroundTransmission:bright.pane.map((v,i)=>(v-dark.pane[i])/255)});
      }
      ceiling.dispose();architecture.children.forEach(o=>o.geometry.dispose());frameMaterial.dispose();renderer.dispose();renderer.forceContextLoss();
      return modes;
    });
    for(const sample of result){
      assert.ok(sample.backgroundTransmission.every(v=>v>=.5),sample.mode+' must continuously transmit at least half the background at normal viewing distances');
      assert.deepEqual(sample.dark.frame,result[0].dark.frame,sample.mode+' must not paint over the roof frame');
      assert.deepEqual(sample.bright.frame,result[0].dark.frame,sample.mode+' roof frame must remain opaque');
      if(sample.mode!=='off')assert.ok(sample.backgroundTransmission.some(v=>v<.9),sample.mode+' LED image must remain visible');
    }
    return result;
  }finally{await page.close();}
}
