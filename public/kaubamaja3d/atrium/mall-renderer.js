import {roofCutaway} from './mall-upper-architecture.js';
import {ShotVisibility} from './mall-visibility.js';
import * as T from '../vendor/three.module.min.js';
import {RoomEnvironment} from '../vendor/RoomEnvironment.js';
import {advanceFraming,cropProjection,motionFraming} from './mall-framing.js';
const CACHED_VIEWS=16;
export function createMallRenderer(container){
  // Architecture already has its own supersampled cache. Multisampling the
  // full live canvas repeats its depth/blend work and leaves no time for the
  // next view on V3D. Keep the opaque canvas at the same pixel resolution.
  const renderer=new T.WebGLRenderer({antialias:false,alpha:false,powerPreference:'high-performance'});
  renderer.localClippingEnabled=true;
  renderer.setClearColor('#081321',1);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.78;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.autoClear=false;
  container.append(renderer.domElement);
  const visibility=new ShotVisibility();
  const architecture=new T.Scene(),life=new T.Scene(),staticRoot=new T.Group();architecture.add(staticRoot);architecture.background=new T.Color('#0d1b30');
  const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment(),environment=pmrem.fromScene(room,.06);room.dispose();pmrem.dispose();architecture.environment=environment.texture;
  const sun=new T.DirectionalLight('#ffe3b4',2.05);sun.position.set(-12,23,17);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.035;sun.shadow.bias=-.00015;sun.shadow.radius=3;
  architecture.add(sun,new T.HemisphereLight('#f5e8cf','#435c4b',1.25));
  const movingLight=new T.DirectionalLight('#ffe3b4',2.05);movingLight.position.copy(sun.position);life.add(movingLight,new T.HemisphereLight('#f5e8cf','#435c4b',1.3));
  const orthographic=new T.OrthographicCamera(-14,14,9,-9,.1,400),perspective=new T.PerspectiveCamera(60,1,.08,400);let camera=orthographic;const quadScene=new T.Scene(),quadCamera=new T.Camera();
  const vertex='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
  const copy=new T.ShaderMaterial({uniforms:{colorImage:{value:null},depthImage:{value:null},zoom:{value:1},pan:{value:new T.Vector2()}},vertexShader:vertex,
    fragmentShader:'uniform sampler2D colorImage;uniform sampler2D depthImage;uniform float zoom;uniform vec2 pan;varying vec2 vUv;void main(){vec2 uv=(vUv-.5)/zoom+.5+pan;gl_FragColor=texture2D(colorImage,uv);gl_FragDepth=texture2D(depthImage,uv).r;}',
    depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth,toneMapped:false});
  const bake=new T.ShaderMaterial({uniforms:{colorImage:{value:null},depthImage:{value:null},toneMappingExposure:{value:.78}},vertexShader:vertex,
    fragmentShader:`uniform sampler2D colorImage;uniform sampler2D depthImage;varying vec2 vUv;
      #include <tonemapping_pars_fragment>
      void main(){vec4 c=texture2D(colorImage,vUv);vec3 linear=ACESFilmicToneMapping(c.rgb);vec3 high=1.055*pow(max(linear,vec3(0.0)),vec3(0.4166666667))-0.055;
      gl_FragColor=vec4(mix(high,linear*12.92,step(linear,vec3(0.0031308))),1.0);gl_FragDepth=texture2D(depthImage,vUv).r;}`,
    depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth,toneMapped:false});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),copy);quad.frustumCulled=false;quadScene.add(quad);
  let scratch=null,current={id:'wide:0',x:0,z:-.7,width:28,offset:[7.5,15,23],height:1.2},width=0,height=0;
  const sourceKey=shot=>shot.sourceId||shot.id;
  const cache=new Map(),available=[],queued=[];let preparationSeconds=3.2;let shotStarted=performance.now(),bakeCount=0,posedKey='',running=false,pending=null,tileBuffer=null,framingKey='',framingAge=0,framing={zoom:1,x:0,y:0};
  function allocateTarget(){
    const size=renderer.getDrawingBufferSize(new T.Vector2()),target=new T.WebGLRenderTarget(size.x,size.y,{depthBuffer:true});target.depthTexture=new T.DepthTexture(size.x,size.y,T.UnsignedIntType);
    renderer.initRenderTarget(target);renderer.setRenderTarget(target);renderer.clear();renderer.setRenderTarget(null);return target;
  }
  function recycle(target){if(target){target.viewport.set(0,0,target.width,target.height);target.scissorTest=false;available.push(target);}}
  function invalidate(resizeTargets=false){
    posedKey='';framingKey='';queued.length=0;recycle(pending?.target);pending=null;tileBuffer?.dispose();tileBuffer=null;
    for(const item of cache.values())recycle(item.target);cache.clear();
    if(resizeTargets){for(const target of available)target.dispose();available.length=0;}
    // Retain a complete quiet camera tour plus the protected arrival views.
    // Recycle the reserved targets instead of allocating them during playback.
    while(available.length<CACHED_VIEWS+1)available.push(allocateTarget());
  }
  function resize(){
    width=container.clientWidth;height=container.clientHeight;
    // Keep characters large while keeping the pixel workload within Pi 4's GPU budget.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,Math.sqrt(1_150_000/(width*height))));renderer.setSize(width,height);
    releaseScratch();invalidate(true);
  }
  function openingBuffer(){
    if(scratch)return;
    const size=renderer.getDrawingBufferSize(new T.Vector2());scratch=new T.WebGLRenderTarget(size.x*2,size.y*2,{type:T.HalfFloatType,samples:0});
    scratch.depthTexture=new T.DepthTexture(size.x*2,size.y*2,T.UnsignedIntType);bake.uniforms.colorImage.value=scratch.texture;bake.uniforms.depthImage.value=scratch.depthTexture;
  }
  function releaseScratch(){scratch?.dispose();scratch=null;bake.uniforms.colorImage.value=null;bake.uniforms.depthImage.value=null;}
  function pose(shot){
    const key=shot.id+':'+width+':'+height;if(key===posedKey)return;posedKey=key;
    // Keep the existing elevated interior cameras: only the opaque roof lifts
    // for an interior overview. Exterior views show the complete roof.
    staticRoot.traverse(object=>{if(object.isMesh)object.visible=object.userData.kind!=='roof'||!roofCutaway(shot);});
    camera=shot.interior||shot.perspective?perspective:orthographic;camera.clearViewOffset();camera.zoom=1;
    const aspect=width/height,viewWidth=shot.width,viewHeight=viewWidth/aspect;
    if(camera.isPerspectiveCamera){camera.aspect=aspect;camera.fov=shot.fov||60;}else{camera.left=-viewWidth/2;camera.right=viewWidth/2;camera.top=viewHeight/2;camera.bottom=-viewHeight/2;}
    camera.position.set(shot.x+shot.offset[0],shot.height+shot.offset[1],shot.z+shot.offset[2]);camera.lookAt(shot.x,shot.height,shot.z);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  function background(shot){
    pose(shot);
    let result=cache.get(sourceKey(shot));
    if(!result){
      // Supersample static architecture once. Reusing an MSAA source across
      // cameras produces delayed framebuffer resolves on the Pi V3D driver.
      openingBuffer();renderer.setRenderTarget(scratch);renderer.clear();renderer.render(architecture,camera);
      result=finishBackground(shot);if(running)releaseScratch();
    }
    result.used=performance.now();return result;
  }
  function finishBackground(shot){
    const target=available.pop()||allocateTarget();
    quad.material=bake;renderer.setRenderTarget(target);renderer.clear();renderer.render(quadScene,quadCamera);quad.material=copy;renderer.setRenderTarget(null);
    return remember(shot,target);
  }
  function remember(shot,target){
    const result={target,shot:shot.sourceShot||shot,used:performance.now()};cache.set(sourceKey(shot),result);bakeCount++;
    if(cache.size>CACHED_VIEWS){let oldest=null;for(const [id,item] of cache)if(id!==sourceKey(shot)&&id!==sourceKey(current)&&!id.startsWith('entry:')&&!id.startsWith('atrium:')&&(!oldest||item.used<oldest[1].used))oldest=[id,item];if(oldest){recycle(oldest[1].target);cache.delete(oldest[0]);}}
    return result;
  }
  function prepareNext(elapsed=1000/30,usedMs=0){
    if(!pending){while(queued.length&&!pending){const shot=queued.shift();if(!cache.has(sourceKey(shot)))pending={shot,tile:0,activate:false,started:performance.now()};}}
    if(!pending||usedMs>8)return;
    // Alternate preparation and animation-only frames. Small tiles leave room
    // for the live glass, people and camera crop on the Pi's shared GPU.
    if(pending.cooldown){pending.cooldown=false;return;}pending.cooldown=true;
    // Let a late animation frame recover before doing optional preparation.
    if(!pending.activate&&elapsed>50&&!pending.late){pending.late=true;return;}pending.late=false;
    // Draw into a small tile buffer, then copy its color AND depth into the
    // final camera image. Switching the full HDR buffer each frame stalls V3D,
    // even with a scissor rectangle; this keeps the per-frame GPU work small.
    const job=pending,size=renderer.getDrawingBufferSize(new T.Vector2()),columns=8,rows=6;
    const index=job.tile++,col=index%columns,row=Math.floor(index/columns);
    const x=Math.floor(col*size.x/columns),y=Math.floor(row*size.y/rows);
    const w=Math.floor((col+1)*size.x/columns)-x,h=Math.floor((row+1)*size.y/rows)-y;
    // 1.35x reaches the native 1080p HDMI pixel count from the 1.15 MP live
    // buffer, leaving GPU time for people and the moving crop. Opening shots
    // retain 2x supersampling.
    if(!tileBuffer){tileBuffer=new T.WebGLRenderTarget(Math.ceil(Math.ceil(size.x/columns)*1.35),Math.ceil(Math.ceil(size.y/rows)*1.35),{type:T.HalfFloatType,samples:0});tileBuffer.depthTexture=new T.DepthTexture(tileBuffer.width,tileBuffer.height,T.UnsignedIntType);}
    if(!job.target)job.target=available.pop()||allocateTarget();
    pose(job.shot);camera.setViewOffset(size.x,size.y,x,size.y-y-h,w,h);camera.updateProjectionMatrix();
    renderer.setRenderTarget(tileBuffer);renderer.clear();renderer.render(architecture,camera);
    bake.uniforms.colorImage.value=tileBuffer.texture;bake.uniforms.depthImage.value=tileBuffer.depthTexture;
    job.target.viewport.set(x,y,w,h);job.target.scissor.set(x,y,w,h);job.target.scissorTest=true;
    quad.material=bake;renderer.setRenderTarget(job.target);renderer.clear();renderer.render(quadScene,quadCamera);quad.material=copy;
    renderer.setRenderTarget(null);
    if(job.tile===columns*rows){preparationSeconds=Math.max(3.2,Math.min(6,preparationSeconds*.65+(performance.now()-(job.started||performance.now()))/1000*.35));job.target.viewport.set(0,0,size.x,size.y);job.target.scissorTest=false;remember(job.shot,job.target);if(job.activate){current=job.shot;shotStarted=performance.now();}pending=null;}
    posedKey='';pose(current);
  }
  resize();window.addEventListener('resize',resize);
  renderer.domElement.addEventListener('webglcontextlost',event=>event.preventDefault());
  renderer.domElement.addEventListener('webglcontextrestored',()=>{invalidate(true);renderer.shadowMap.needsUpdate=true;});
  // Chromium can retain previous kiosk pages in its history cache. Release
  // their large GPU targets on navigation instead of accumulating contexts.
  window.addEventListener('pagehide',()=>renderer.forceContextLoss());
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  return{renderer,architecture,life,staticRoot,get camera(){return camera;},invalidate,
    addVisibilityGeometry:(geometry,material,meta)=>visibility.add(geometry,material,meta),
    prepareArchitecture(){staticRoot.updateMatrixWorld(true);staticRoot.traverse(o=>{o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false;});visibility.prepare();},
    visibility:(shot,actor)=>visibility.check(shot,actor),
    get readyShots(){return [...cache.values()].map(item=>item.shot);},
    get preparationSeconds(){return preparationSeconds;},
    setBounds(left,right,back=-20,front=20){const cx=(left+right)/2,cz=(back+front)/2;sun.position.set(cx-20,55,cz+35);sun.target.position.set(cx,0,cz);architecture.add(sun.target);const extent=Math.max(right-left,front-back)*.65+12;Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:.5,far:180});sun.shadow.camera.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true;},
    setShot(shot){if(running&&!cache.has(sourceKey(shot))&&cache.has(sourceKey(current))){if(pending?.shot.id!==shot.id){recycle(pending?.target);pending={shot,tile:0,activate:true};}else pending.activate=true;}else{recycle(pending?.target);pending=null;current=shot;shotStarted=performance.now();}},
    hasShot(shot){return cache.has(sourceKey(shot));},
    // Automatic editing only commits a complete, freshly checked shot. A bake
    // finishing never decides when to cut or which visitor is on screen.
    commitShot(shot){if(!cache.has(sourceKey(shot)))return false;current=shot;shotStarted=performance.now();posedKey='';pose(current);return true;},
    cancelPreload(){queued.length=0;if(pending&&!pending.activate){recycle(pending.target);pending=null;}},
    preload(shot,replace=false){
      shot=shot?.sourceShot||shot;
      if(!running||!shot||cache.has(sourceKey(shot))||shot.id===current.id||pending?.shot.id===shot.id)return;
      if(replace&&pending&&!pending.activate&&pending.tile<8){recycle(pending.target);pending=null;}
      if(!pending){pending={shot,tile:0,activate:false,started:performance.now()};return;}
      if(!queued.some(s=>s.id===shot.id)){if(replace)queued.unshift(shot);else queued.push(shot);queued.splice(2);}
    },
    async prepare(){
      visibility.prepare();await renderer.compileAsync(life,camera);
      // Warm the actual cached-color/depth composite before opening the
      // curtain too; compiling only the people left its first draw on screen.
      this.render(null,0);renderer.getContext().finish();releaseScratch();running=true;
    },
    prepareNext,
    prime(shot){background(shot);pose(current);},
    render(subject=null,dt=1/30){
      pose(current);camera.zoom=1;camera.updateProjectionMatrix();const image=background(current);
      const motion={zoom:1,seconds:11,...current.motion};
      if(framingKey!==current.id){framingKey=current.id;framingAge=0;framing=motionFraming(motion,0);}
      framingAge+=Math.max(0,dt);
      framing=advanceFraming(framing,null,{...motion,age:framingAge,dt});
      cropProjection(camera,framing);copy.uniforms.zoom.value=framing.zoom;copy.uniforms.pan.value.set(framing.x,framing.y);
      copy.uniforms.colorImage.value=image.target.texture;copy.uniforms.depthImage.value=image.target.depthTexture;renderer.setRenderTarget(null);renderer.clear();renderer.render(quadScene,quadCamera);renderer.render(life,camera);
    },
    clearArchitecture(){visibility.clear();while(staticRoot.children.length){const o=staticRoot.children[0];o.traverse(child=>{child.geometry?.dispose();if(child.userData.ownedMaterial){child.material.map?.dispose();child.material.bumpMap?.dispose();child.material.dispose();}});staticRoot.remove(o);}invalidate();},
    project(x,y,z){return new T.Vector3(x,y,z).project(camera);},
    get aspect(){return width/height;},get shot(){return current;},get diagnostics(){return{cachedShots:cache.size,bakeCount,preparationSeconds,queuedShots:queued.map(s=>s.id),preparingShot:pending?.activate?pending.shot.id:null,prefetchingShot:pending&&!pending.activate?pending.shot.id:null,framing:{...framing},cameraType:camera.isPerspectiveCamera?'perspective':'orthographic',hiddenWalls:[...staticRoot.children].filter(o=>o.userData.kind==='wall'&&!o.visible).length,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,resolution:renderer.getDrawingBufferSize(new T.Vector2()).toArray()};},
  };
}
