import * as T from '../vendor/three.module.min.js';
import {interiorPanoramaLayout} from './interior-panorama-layout.js';
import {exteriorLedView} from './mall-led-view.js';
import {INTERIOR_SHOW_SECONDS,INTERIOR_SHOW_VERSION,interiorShowFrame,interiorShowZones} from './interior-show-program.js';
import {createInteriorShowMaterial} from './interior-show-material.js';
import {loadArtworkTexture,warmSceneTextures} from './mall-media.js';

export function createInteriorPanorama(stage,layout,ledRest){
 let screen=null,disposed=false,active=true,failed=false,needsFrame=false;
 // The decorative screens can start after the building is already visible.
 // A slow artwork download must not hold the opening camera behind a curtain.
 void buildInteriorPanorama(stage,layout,ledRest).then(value=>{
  if(disposed)value.dispose();else{screen=value;screen.setPlayback(active);needsFrame=true;}
 }).catch(()=>{failed=true;});
 return{
  update(dt){screen?.update(dt);needsFrame=false;},setPlayback(value){active=!!value;screen?.setPlayback(active);},get needsFrame(){return needsFrame;},
  get state(){return screen?.state??{source:INTERIOR_SHOW_VERSION,failed,ready:false,visible:false,playing:false,videoDecoders:0};},
  dispose(){disposed=true;screen?.dispose();},
 };
}

async function buildInteriorPanorama(stage,layout,ledRest){
 const displayLevel=ledRest?.displayLevel??{value:1},plan=interiorPanoramaLayout(layout.upperLevel),zones=interiorShowZones(plan);
 const base=new URL(`./media/${INTERIOR_SHOW_VERSION}/`,import.meta.url),maps={};
 let metadata,failed=false;
 try{
  const response=await fetch(new URL('layout.json',base));if(!response.ok)throw Error('Interior artwork layout unavailable');metadata=await response.json();
  const scale=stage.quality?.artworkScale??1,small=scale<=.5;
  const results=await Promise.allSettled(['rooms','detail','city','invitation','labels','logo'].map(async name=>{
   // Download the device-sized artwork, instead of resizing a full-size PNG
   // after it has already crossed the network.
   maps[name]=await loadArtworkTexture(new URL(`${name}${small?'-small':''}.webp`,base).href,small?scale*2:scale,{bitmap:small});
  }));
  if(results.some(result=>result.status==='rejected'))throw Error('Interior artwork unavailable');
 }catch{
  failed=true;for(const texture of Object.values(maps))texture.dispose();
  return{update(){},setPlayback(){},get state(){return{source:INTERIOR_SHOW_VERSION,failed,ready:false,visible:false,playing:false,videoDecoders:0};},dispose(){}};
 }
 const positions=[],uvs=[],walls=[],views=[];
 for(const p of plan.panes){
  const center=(p.u0+p.u1)/2*plan.length,zone=zones.find(z=>center>=z.offset-1e-5&&center<=z.offset+z.length+1e-5)||zones[0];
  const tx=p.nz,tz=-p.nx,half=p.width/2,bottom=p.y-p.height/2,top=p.y+p.height/2;
  const corners=[[p.x-tx*half,bottom,p.z-tz*half],[p.x+tx*half,bottom,p.z+tz*half],[p.x+tx*half,top,p.z+tz*half],[p.x-tx*half,top,p.z-tz*half]];
  const uv=[[p.u0,0],[p.u1,0],[p.u1,1],[p.u0,1]];
  for(const i of[0,1,2,0,2,3]){positions.push(...corners[i]);uvs.push(...uv[i]);walls.push((uv[i][0]*plan.length-zone.offset)/zone.length,zone.index,zone.aspect,Number(zone.copy));}
  views.push({...p,sphere:new T.Sphere(new T.Vector3(p.x,p.y,p.z),Math.hypot(p.width,p.height)/2)});
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geometry.setAttribute('wall',new T.Float32BufferAttribute(walls,4));geometry.computeBoundingSphere();
 const material=createInteriorShowMaterial(metadata,maps,displayLevel),mesh=new T.Mesh(geometry,material);
 mesh.name='Interior panoramic LED';mesh.renderOrder=4;
 // Upload and compile off screen before adding the finished display. This
 // avoids a synchronous shader/texture stall during a camera movement.
 const warmup=new T.Scene();warmup.add(mesh);
 try{await warmSceneTextures(stage.renderer,warmup);await stage.renderer.compileAsync(warmup,stage.camera);}
 catch{for(const texture of Object.values(maps))texture.dispose();material.dispose();geometry.dispose();throw Error('Interior display unavailable');}
 warmup.remove(mesh);mesh.visible=false;stage.life.add(mesh);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),matrix=new T.Matrix4(),frustum=new T.Frustum();
 let active=true,visible=false,elapsed=0,ended=false,disposed=false,playing=false,updates=0,cycle=0,last=performance.now();
 function update(dt){
  if(disposed)return;
  const now=performance.now(),step=Math.min(.16,Math.max(0,Number.isFinite(dt)?dt:(now-last)/1000));last=now;
  matrix.multiplyMatrices(stage.camera.projectionMatrix,stage.camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);
  const interior=!exteriorLedView(stage.shot);
  visible=displayLevel.value>0&&interior&&views.some(p=>(stage.camera.position.x-p.x)*p.nx+(stage.camera.position.z-p.z)*p.nz>.03&&frustum.intersectsSphere(p.sphere));mesh.visible=visible;
  if(ended&&(!ledRest||ledRest.canPlay)){elapsed=0;ended=false;cycle++;}
  playing=active&&interior&&displayLevel.value>0&&!document.hidden&&!reduced.matches&&(!ledRest||ledRest.canPlay)&&!ended;
  if(playing){elapsed=Math.min(INTERIOR_SHOW_SECONDS,elapsed+step);updates++;if(elapsed>=INTERIOR_SHOW_SECONDS){ended=true;playing=false;ledRest?.completeCycle();}}
  const frame=interiorShowFrame(reduced.matches?22:elapsed);
  if(ledRest?.showClock){ledRest.showClock.time=frame.time;ledRest.showClock.cycle=cycle;}
  material.uniforms.time.value=frame.time;material.uniforms.controls.value.set(frame.sketch,frame.material,frame.travel,frame.invitation);material.uniforms.acts.value.set(frame.brand,frame.open,frame.address,frame.city);
 }
 return{update,setPlayback(value){active=!!value;if(!active)playing=false;last=performance.now();},get state(){return{
  source:INTERIOR_SHOW_VERSION,panes:views.length,walls:plan.edges.length,perimeter:plan.length,drawCalls:visible?1:0,displayLevel:displayLevel.value,
  active,visible,playing,ended,ready:true,failed,reducedMotion:reduced.matches,muted:true,time:elapsed,duration:INTERIOR_SHOW_SECONDS,
  chapter:interiorShowFrame(elapsed).chapter,resolution:[metadata.width,metadata.height],textureResolution:[maps.rooms.image.width,maps.rooms.image.height],textureVersion:maps.rooms.version,animationFrames:updates,decoded:0,dropped:0,videoDecoders:0,staticAtlases:true,
 }},dispose(){disposed=true;for(const texture of Object.values(maps))texture.dispose();material.dispose();geometry.dispose();stage.life.remove(mesh);}};
}
