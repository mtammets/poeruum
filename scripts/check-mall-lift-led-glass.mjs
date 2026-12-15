/* global document */
import assert from 'node:assert/strict'

export async function checkLiftLedGlass(context,origin){
  const page=await context.newPage()
  await page.route('**/__lift_glass_check',r=>r.fulfill({ contentType:'text/html',body:'<!doctype html><title>Lift glass check</title>' }))
  try{
    await page.goto(origin+'/__lift_glass_check')
    const result=await page.evaluate(async()=>{
      const T=await import('/kaubamaja3d/vendor/three.module.min.js')
      const {createLiftLed}=await import('/kaubamaja3d/atrium/mall-lift-led.js')
      const {buildLiftShaft}=await import('/kaubamaja3d/atrium/mall-lift.js')
      const {makeLiftLayout}=await import('/kaubamaja3d/atrium/mall-lift-layout.js')
      const {DEFAULT_LIFT_LED}=await import('/kaubamaja3d/atrium/lift-led-settings.js')
      const lift=makeLiftLayout({info:{},corner:{}}),r=lift.footprint,life=new T.Scene(),architecture=new T.Scene()
      const renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(240,780);renderer.autoClear=false;document.body.append(renderer.domElement)
      const camera=new T.OrthographicCamera(-1.6,1.6,5.2,-5.2,.1,100),frameMaterial=new T.MeshBasicMaterial({color:'#123d24'})
      buildLiftShaft(lift,{box(x,y,z,w,h,d){const box=new T.Mesh(new T.BoxGeometry(w,h,d),frameMaterial);box.position.set(x,y,z);architecture.add(box)},glassPanel(){},texture(){},picture(){}})
      const led=createLiftLed({life,camera},lift,{endpoint:null});led.setPlayback(false)
      const gl=renderer.getContext(),buffer=new Uint8Array(240*780*4)
      function pixel(point){const p=new T.Vector3(...point).project(camera),x=Math.floor((p.x+1)*120),y=Math.floor((p.y+1)*390),i=(y*240+x)*4;return [...buffer.slice(i,i+3)]}
      function render(color,points){renderer.setClearColor(color,1);renderer.clear();renderer.render(architecture,camera);renderer.render(life,camera);gl.readPixels(0,0,240,780,gl.RGBA,gl.UNSIGNED_BYTE,buffer);return points.map(pixel)}
      const samples=[]
      for(const [side,position,pane,post] of [
        ['back',[lift.x,4.76,r.z1+15],[lift.x,6.8,r.z1],[r.x0,6.8,r.z1+.055]],
        ['right',[r.x1+15,4.76,lift.z],[r.x1,6.8,lift.z],[r.x1+.055,6.8,r.z0]],
        ['left',[r.x0-15,4.76,lift.z],[r.x0,6.8,lift.z],[r.x0-.055,6.8,r.z1]],
        ['front',[lift.x,4.76,r.z0-15],[lift.x,4.4,r.z0],[r.x1,6.8,r.z0-.055]],
      ]){
        camera.position.set(...position);camera.lookAt(lift.x,4.76,lift.z);camera.updateMatrixWorld()
        const points=[pane,post,...(side==='front'?[[lift.x,2,r.z0],[lift.x,7.4,r.z0]]:[])]
        for(const mode of ['off','visual','brand']){
          await led.setSettings({...DEFAULT_LIFT_LED,mode});led.update(0)
          const dark=render('#000000',points),bright=render('#ffffff',points)
          samples.push({side,mode,dark,bright,transmission:bright[0].map((v,i)=>(v-dark[0][i])/255)})
        }
      }
      await led.setSettings({...DEFAULT_LIFT_LED,mode:'visual'});led.setPlayback(true);led.update(.033);const before=led.state.time;led.setPlayback(false);led.update(1);const after=led.state.time
      led.dispose();architecture.children.forEach(o=>o.geometry.dispose());frameMaterial.dispose();renderer.dispose();renderer.forceContextLoss()
      return{samples,pausedTimeStable:before===after}
    })
    assert.ok(result.pausedTimeStable)
    for(const sample of result.samples){
      const off=result.samples.find(s=>s.side===sample.side&&s.mode==='off')
      assert.deepEqual(sample.dark[1],off.dark[1],sample.side+' foreground post must not be covered')
      assert.ok(sample.transmission.every(v=>v>=.5),sample.side+' must transmit the background')
      if(sample.side==='front')assert.deepEqual(sample.dark.slice(2),off.dark.slice(2),'LED must leave both door openings clear')
    }
    return result
  }finally{await page.close()}
}
