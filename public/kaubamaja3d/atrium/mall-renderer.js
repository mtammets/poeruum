import {CINEMA_SAMPLING_GLSL} from './mall-cinema-sampling.js';
import {backgroundKey,cameraViewKey} from './mall-camera-view.js';
import {CinemaRenderer} from './mall-cinema-renderer.js';
import {cinemaSources} from './mall-cinema.js';
import {roofCutaway} from './mall-upper-architecture.js';
import {ShotVisibility} from './mall-visibility.js';
import * as T from '../vendor/three.module.min.js';
import {RoomEnvironment} from '../vendor/RoomEnvironment.js';
import {advanceFraming,cropProjection,motionFraming} from './mall-framing.js';
import {drawingSize,backgroundSize} from './mall-quality.js';
import {FrameTargets} from './mall-frame-cache.js';
import {warmSceneTextures,yieldToBrowser} from './mall-media.js';
export function createMallRenderer(container,{quality}){
  const renderer=new T.WebGLRenderer({antialias:quality.current.antialias,alpha:false,powerPreference:'high-performance'});
  renderer.localClippingEnabled=true;
  renderer.setClearColor('#081321',1);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.78;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.autoClear=false;
  container.append(renderer.domElement);
  const visibility=new ShotVisibility();
  const architecture=new T.Scene(),life=new T.Scene(),staticRoot=new T.Group();architecture.add(staticRoot);architecture.background=new T.Color('#0d1b30');
  const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment(),environment=pmrem.fromScene(room,.06);room.dispose();pmrem.dispose();architecture.environment=environment.texture;
  const sun=new T.DirectionalLight('#ffe3b4',2.05);sun.position.set(-12,23,17);sun.castShadow=true;sun.shadow.mapSize.set(quality.current.shadowSize,quality.current.shadowSize);sun.shadow.normalBias=.035;sun.shadow.bias=-.00015;sun.shadow.radius=3;
  architecture.add(sun,new T.HemisphereLight('#f5e8cf','#435c4b',1.25));
  const movingLight=new T.DirectionalLight('#ffe3b4',2.05);movingLight.position.copy(sun.position);const movingAmbient=new T.HemisphereLight('#f5e8cf','#435c4b',1.3);life.add(movingLight,movingAmbient);
  const baseKey=movingLight.color.clone(),baseAmbient=movingAmbient.color.clone(),atmosphereColor=new T.Color('#ffffff');let atmosphereAmount=0;
  const orthographic=new T.OrthographicCamera(-14,14,9,-9,.1,400),perspective=new T.PerspectiveCamera(60,1,.08,400);let camera=orthographic;const quadScene=new T.Scene(),quadCamera=new T.Camera();
  const vertex='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
  const copy=new T.ShaderMaterial({uniforms:{colorImage:{value:null},depthImage:{value:null},atmosphere:{value:new T.Color(1,1,1)},zoom:{value:1},pan:{value:new T.Vector2()}},vertexShader:vertex,
    fragmentShader:'uniform sampler2D colorImage;uniform sampler2D depthImage;uniform float zoom;uniform vec2 pan;uniform vec3 atmosphere;varying vec2 vUv;void main(){vec2 uv=(vUv-.5)/zoom+.5+pan;gl_FragColor=texture2D(colorImage,uv);gl_FragColor.rgb*=atmosphere;gl_FragDepth=texture2D(depthImage,uv).r;}',
    depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth,toneMapped:false});
  const bake=new T.ShaderMaterial({uniforms:{colorImage:{value:null},depthImage:{value:null},cinemaSource:{value:false},toneMappingExposure:{value:.78}},vertexShader:vertex,
    fragmentShader:`uniform sampler2D colorImage;uniform sampler2D depthImage;uniform bool cinemaSource;varying vec2 vUv;
      #include <tonemapping_pars_fragment>
      ${CINEMA_SAMPLING_GLSL}
      void main(){float depth=texture2D(depthImage,vUv).r;vec4 c=cinemaSource?cinemaSample(colorImage,depthImage,vUv,cinemaDistance(depth)):texture2D(colorImage,vUv);vec3 linear=ACESFilmicToneMapping(c.rgb);vec3 high=1.055*pow(max(linear,vec3(0.0)),vec3(0.4166666667))-0.055;
      gl_FragColor=vec4(mix(high,linear*12.92,step(linear,vec3(0.0031308))),1.0);gl_FragDepth=depth;}`,
    depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth,toneMapped:false});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),copy);quad.frustumCulled=false;quadScene.add(quad);
  let current={id:'wide:0',x:0,z:-.7,width:28,offset:[7.5,15,23],height:1.2},width=0,height=0;
  const sourceKey=backgroundKey;
  const cache=new Map(),queued=[];let preparationSeconds=3.2,bakeCount=0,posedKey='',running=false,pending=null,tileBuffer=null,priorityShot=null,reservedShot=null;
  let framingKey='',framingAge=0,framing={zoom:1,x:0,y:0},generation=0,displayed=null,held=null,priming=false,lost=false,restoring=false,leaving=false;
  const pool=new FrameTargets({budget:quality.current.cacheBytes,
    create(w,h){const target=new T.WebGLRenderTarget(w,h,{depthBuffer:true});target.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);return target;},
    destroy:target=>target.dispose(),
  });
  const cinema=new CinemaRenderer({renderer,architecture,staticRoot,life,cache,aspect:()=>width/height,proxyLimit:quality.current.proxyLimit,protectedShots:()=>[current,priorityShot]});let requestedCinema=null;
  function selectShot(shot){
    // A cut supersedes any older request, even if its background is still
    // baking. That image may finish caching, but cannot select a camera again.
    if(pending)pending.activate=false;requestedCinema=null;
    // A temporary bridge keeps the intended next edit. A real cut accepts a
    // new selection, including a better visitor angle than the prepared one.
    if(!shot.bridge||priorityShot?.id===shot.id)priorityShot=null;
    if(current.id!==shot.id){framingKey='';cinema.restart();}
    current=shot;posedKey='';pose(current);
  }
  function recycle(target){if(target){target.viewport.set(0,0,target.width,target.height);target.scissorTest=false;pool.recycle(target);}}
  function releaseTile(){tileBuffer?.dispose();tileBuffer=null;bake.uniforms.colorImage.value=null;bake.uniforms.depthImage.value=null;}
  function captureCinema(){
    if(!displayed?.cinema||!cinema.ready(current))return;
    pose(current);cinema.render(current,0,camera);
    const size=renderer.getDrawingBufferSize(new T.Vector2()),protectedTargets=new Set([...cinemaSources(current),...(reservedShot?[reservedShot]:[])].map(s=>cache.get(sourceKey(s))?.target));
    const target=pool.take(size.x,size.y,cache,protectedTargets);if(!target)return;
    renderer.setRenderTarget(target);renderer.clear();renderer.render(cinema.scene,camera);renderer.setRenderTarget(null);
    const {eye,aim}=cinema.state,displayShot={id:current.id+':retained',x:aim[0],height:aim[1],z:aim[2],offset:eye.map((v,i)=>v-aim[i]),perspective:true,fov:camera.fov,space:current.space};
    displayed={target,displayShot,aspect:width/height,framing:{zoom:1,x:0,y:0}};
  }
  function invalidate({retain=false,preserveMotion=false}={}){
    if(retain)captureCinema();cinema.reset({preserveMotion});requestedCinema=null;
    generation++;posedKey='';if(!preserveMotion)framingKey='';queued.length=0;pending=null;priorityShot=null;
    held=retain&&displayed&&pool.owned.has(displayed.target)?{...displayed,preserveMotion}:null;
    if(!held)displayed=null;
    cache.clear();pool.clear(held?.target);releaseTile();quality.reset();
  }
  function resize(force=false){
    const w=container.clientWidth,h=container.clientHeight;
    const size=drawingSize(w,h,window.devicePixelRatio,quality.current.pixels,renderer.capabilities.maxTextureSize);
    if(!size||lost)return;
    if(!force&&w===width&&h===height&&renderer.domElement.width===size.width&&renderer.domElement.height===size.height)return;
    if(!force&&w===width&&h===height){
      // Adaptive pixel density does not change the lens or aspect. Keep ready
      // backgrounds, moving-camera geometry and the pending edit intact.
      renderer.setPixelRatio(size.ratio);qualityRevision=quality.current.revision;return;
    }
    // Keep one complete view and its projection while its replacement bakes.
    // Older spares and cached views are released before allocating anything new.
    captureCinema();cinema.reset();
    if(displayed&&pool.owned.has(displayed.target))held={...displayed};
    const keep=held?.target;cache.clear();pool.clear(keep);pending=null;priorityShot=null;queued.length=0;generation++;releaseTile();
    width=w;height=h;renderer.setPixelRatio(size.ratio);renderer.setSize(width,height);
    posedKey='';qualityRevision=quality.current.revision;quality.reset();if(running){if(current.cinema)prefetch(current);else pending=job(current,true);}
  }
  function pose(shot,aspect=width/height){
    const key=shot.id+':'+cameraViewKey(shot,aspect);if(key===posedKey)return;posedKey=key;
    // Keep the existing elevated interior cameras: only the opaque roof lifts
    // for an interior overview. Exterior views show the complete roof.
    staticRoot.traverse(object=>{if(object.isMesh)object.visible=object.userData.kind!=='roof'||!roofCutaway(shot);});
    camera=shot.interior||shot.perspective?perspective:orthographic;camera.clearViewOffset();camera.zoom=1;
    const viewWidth=shot.width,viewHeight=viewWidth/aspect;
    if(camera.isPerspectiveCamera){camera.aspect=aspect;camera.fov=shot.fov||60;}else{camera.left=-viewWidth/2;camera.right=viewWidth/2;camera.top=viewHeight/2;camera.bottom=-viewHeight/2;}
    camera.position.set(shot.x+shot.offset[0],shot.height+shot.offset[1],shot.z+shot.offset[2]);camera.lookAt(shot.x,shot.height,shot.z);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  function job(shot,activate=false){return{shot,activate,tile:0,generation,started:performance.now()};}
  function poseDisplay(){
    if(held&&!cache.has(sourceKey(current)))pose(held.displayShot,held.aspect);
    else pose(cache.get(sourceKey(current))?.shot||current);
  }
  function remember(work){
    const result={target:work.target,shot:work.shot.sourceShot||work.shot,used:performance.now(),aspect:width/height,generation};
    cache.set(sourceKey(work.shot),result);bakeCount++;if(work.shot.role==='cinema-source')cinema.readDepth(result);
    if(work.activate)selectShot(work.shot);
    return result;
  }
  function bakeTile(work){
    if(work.generation!==generation||lost)return false;
    if(!work.target){
      const size=renderer.getDrawingBufferSize(new T.Vector2());
      work.size=backgroundSize({width:size.x,height:size.y},work.shot,quality.current.pixels,pool.budget,renderer.capabilities.maxTextureSize);
      // Preparing the second anchor must not evict the first. On a phone,
      // reserved visitor views can otherwise crowd out every new drone pair.
      const platePrefix=work.shot.role==='cinema-source'?work.shot.id.replace(/:plate:\d+$/,':plate:'):null;
      const paired=platePrefix?[...cache].filter(([id])=>id.startsWith(platePrefix)).map(([,entry])=>entry.target):[];
      // The next edit owns its ready anchors until it is shown or cancelled.
      // Later lookahead must not evict them and send the director into bridges.
      const priority=priorityShot?cinemaSources(priorityShot):[];
      work.target=pool.take(work.size.width,work.size.height,cache,new Set([displayed?.target,held?.target,reservedShot&&cache.get(sourceKey(reservedShot))?.target,...paired,
        ...priority.map(s=>cache.get(sourceKey(s))?.target),...cinemaSources(current).map(s=>cache.get(sourceKey(s))?.target)]));
      if(!work.target){
        // Optional lookahead can wait for the next cut to release old anchors.
        // A full cache alone is not a GPU failure or a reason to lower quality.
        if(priorityShot&&!work.activate&&!priority.some(s=>sourceKey(s)===sourceKey(work.shot)))return false;
        quality.failure();resize(true);return false;
      }
    }
    const {width:wTotal,height:hTotal}=work.size,columns=8,rows=6;
    const index=work.tile++,col=index%columns,row=Math.floor(index/columns);
    const x=Math.floor(col*wTotal/columns),y=Math.floor(row*hTotal/rows);
    const w=Math.floor((col+1)*wTotal/columns)-x,h=Math.floor((row+1)*hTotal/rows)-y;
    const tileWidth=Math.ceil(Math.ceil(wTotal/columns)*1.5),tileHeight=Math.ceil(Math.ceil(hTotal/rows)*1.5);
    // The same small HDR tile buffer is used for opening and later views.
    // There is no full-screen supersampled allocation, even on Retina displays.
    if(!tileBuffer||tileBuffer.width!==tileWidth||tileBuffer.height!==tileHeight){
      releaseTile();tileBuffer=new T.WebGLRenderTarget(tileWidth,tileHeight,{type:T.HalfFloatType,samples:0});
      tileBuffer.depthTexture=new T.DepthTexture(tileWidth,tileHeight,T.UnsignedIntType);
    }
    pose(work.shot);camera.zoom=1;camera.setViewOffset(wTotal,hTotal,x,hTotal-y-h,w,h);if(camera.isPerspectiveCamera)camera.aspect=width/height;camera.updateProjectionMatrix();
    renderer.setRenderTarget(tileBuffer);renderer.clear();renderer.render(architecture,camera);
    bake.uniforms.colorImage.value=tileBuffer.texture;bake.uniforms.depthImage.value=tileBuffer.depthTexture;
    bake.uniforms.cinemaSource.value=work.shot.role==='cinema-source';
    work.target.viewport.set(x,y,w,h);work.target.scissor.set(x,y,w,h);work.target.scissorTest=true;
    quad.material=bake;renderer.setRenderTarget(work.target);renderer.clear();renderer.render(quadScene,quadCamera);quad.material=copy;
    renderer.setRenderTarget(null);posedKey='';
    if(work.tile===columns*rows){
      work.target.viewport.set(0,0,wTotal,hTotal);work.target.scissorTest=false;remember(work);
    }
    return true;
  }
  let qualityRevision=quality.current.revision;
  function prefetch(shot,replace=false){
    if(!shot)return;
    if(replace){
      priorityShot=shot;
      const keys=new Set(cinemaSources(shot).map(sourceKey));
      const missing=[...keys].some(key=>!cache.has(key));
      if(missing&&pending&&!pending.activate&&!keys.has(sourceKey(pending.shot))&&pending.tile<8){recycle(pending.target);pending=null;}
      queued.sort((a,b)=>Number(keys.has(sourceKey(b)))-Number(keys.has(sourceKey(a))));
    }
    if(shot?.cinema){cinema.request(shot);for(const source of cinemaSources(shot))prefetch(source,false);return;}
    shot=shot.sourceShot||shot;
    if(!running||cache.has(sourceKey(shot))||sourceKey(shot)===sourceKey(current)||pending&&sourceKey(pending.shot)===sourceKey(shot))return;
    if(!pending){pending=job(shot);return;}
    if(!queued.some(s=>sourceKey(s)===sourceKey(shot))){
      if(replace||priorityShot&&cinemaSources(priorityShot).some(s=>sourceKey(s)===sourceKey(shot)))queued.unshift(shot);else queued.push(shot);
      queued.splice(4);
    }
  }
  function prepareNext(elapsed=1000/30,usedMs=0){
    if(current.cinema&&!cinema.ready(current))prefetch(current);
    if(usedMs<6)cinema.prepareNext();
    if(requestedCinema&&cinema.ready(requestedCinema))selectShot(requestedCinema);
    if(lost||priming||!running)return;
    quality.observe(elapsed);
    if(qualityRevision!==quality.current.revision){qualityRevision=quality.current.revision;resize();}
    resize();
    if(!pending&&!current.cinema&&!cache.has(sourceKey(current)))pending=job(current,true);
    if(!pending){while(queued.length&&!pending){const shot=queued.shift();if(!cache.has(sourceKey(shot)))pending=job(shot);}}
    if(!pending||usedMs>8&&!pending.activate)return;
    // At most one tile per frame. Use every frame while there is headroom;
    // back off immediately when cadence or the current CPU work is strained.
    const strained=elapsed>40||usedMs>5;
    if(strained&&pending.cooldown){pending.cooldown=false;return;}pending.cooldown=strained;
    if(!pending.activate&&elapsed>50&&!pending.late){pending.late=true;return;}pending.late=false;
    const work=pending;
    if(bakeTile(work)&&work.tile===48){
      preparationSeconds=Math.max(1.6,Math.min(6,preparationSeconds*.65+(performance.now()-work.started)/1000*.35));
      if(pending===work)pending=null;
    }
    posedKey='';poseDisplay();
  }
  resize();window.addEventListener('resize',()=>resize());
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;if(!leaving)quality.failure();});
  renderer.domElement.addEventListener('webglcontextrestored',()=>{lost=false;restoring=true;invalidate();resize(true);renderer.shadowMap.needsUpdate=true;});
  // Chromium can retain previous kiosk pages in its history cache. Release
  // their large GPU targets on navigation instead of accumulating contexts.
  window.addEventListener('pagehide',()=>{leaving=true;invalidate();renderer.forceContextLoss();});
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  return{renderer,architecture,life,staticRoot,get camera(){return camera;},invalidate,
    setAtmosphere(color,amount){atmosphereColor.copy(color);atmosphereAmount=amount;copy.uniforms.atmosphere.value.setRGB(1,1,1).lerp(atmosphereColor,amount);cinema.atmosphere(copy.uniforms.atmosphere.value);movingLight.color.copy(baseKey).lerp(atmosphereColor,amount*.65);movingAmbient.color.copy(baseAmbient).lerp(atmosphereColor,amount);},
    get quality(){return quality.current;},resetTiming:()=>quality.reset(),
    seekOpening(age){
      if(current.role!=='overview')return;
      framingKey=current.id;framingAge=Math.max(0,Math.min(30,age));framing=motionFraming(current.motion,framingAge);
      if(held?.displayShot?.id===current.id)held.framing={...framing};
    },
    get needsFrame(){return !lost&&(restoring||!!held||(current.cinema?!cinema.ready(current):!cache.has(sourceKey(current))));},
    addVisibilityGeometry:(geometry,material,meta)=>visibility.add(geometry,material,meta),
    async prepareArchitecture(){
      staticRoot.updateMatrixWorld(true);staticRoot.traverse(o=>{o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false;});
      await visibility.prepareAsync(yieldToBrowser);cinema.syncScene();await yieldToBrowser();
      await warmSceneTextures(renderer,architecture);await renderer.compileAsync(architecture,camera);
    },
    visibility:(shot,actor)=>visibility.check(shot,actor),
    get readyShots(){return [...cache.values()].map(item=>item.shot).filter(shot=>shot.role!=='cinema-source');},
    get preparationSeconds(){return preparationSeconds;},
    reserveShot(shot){reservedShot=shot?.cinema?null:shot;},
    setBounds(left,right,back=-20,front=20){const cx=(left+right)/2,cz=(back+front)/2;sun.position.set(cx-20,55,cz+35);sun.target.position.set(cx,0,cz);architecture.add(sun.target);const extent=Math.max(right-left,front-back)*.65+12;Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:.5,far:180});sun.shadow.camera.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true;},
    setShot(shot){
      requestedCinema=null;priorityShot=null;if(pending)pending.activate=false;
      if(shot.cinema){if(cinema.ready(shot))selectShot(shot);else{requestedCinema=shot;prefetch(shot,true);}return;}
      if(running&&!cache.has(sourceKey(shot))&&(held||cache.has(sourceKey(current)))){
        if(!pending||sourceKey(pending.shot)!==sourceKey(shot)){recycle(pending?.target);pending=job(shot,true);}else pending.activate=true;
      }else{recycle(pending?.target);pending=null;selectShot(shot);}
    },
    hasShot(shot){return shot.cinema?cinema.ready(shot):cache.has(sourceKey(shot));},
    // Automatic editing only commits a complete, freshly checked shot. A bake
    // finishing never decides when to cut or which visitor is on screen.
    commitShot(shot){if(shot.cinema?!cinema.ready(shot):!cache.has(sourceKey(shot)))return false;selectShot(shot);return true;},
    cancelPreload(){requestedCinema=null;priorityShot=null;cinema.cancel();queued.length=0;if(pending&&!pending.activate){recycle(pending.target);pending=null;}},
    preload:prefetch,
    async prepare(){
      visibility.prepare();await warmSceneTextures(renderer,life);await renderer.compileAsync(life,camera);await cinema.warm(camera);
      // Warm the actual cached-color/depth composite before opening the
      // curtain too; compiling only the people left its first draw on screen.
      if(!cache.has(sourceKey(current)))await this.prime(current);
      this.render(null,0);renderer.getContext().finish();releaseTile();running=true;
    },
    prepareNext,
    async prime(shot){
      if(shot.cinema){for(const source of cinemaSources(shot))await this.prime(source);await cinema.prime(shot);return;}
      if(cache.has(sourceKey(shot)))return;
      const work=job(shot);priming=true;
      try{while(work.tile<48&&work.generation===generation&&!lost){
        if(!bakeTile(work))break;
        if(work.tile%4===0)await new Promise(resolve=>requestAnimationFrame(resolve));
      }}finally{priming=false;posedKey='';poseDisplay();}
    },
    render(subject=null,dt=1/30){
      if(lost)return false;
      if(current.cinema&&cinema.ready(current)){pose(current);framing={zoom:1,x:0,y:0};cinema.render(current,dt,camera);displayed={cinema:true};if(held){pool.release(held.target);held=null;}if(restoring){restoring=false;renderer.domElement.dispatchEvent(new Event('mall:renderer-ready'));}return true;}
      const image=cache.get(sourceKey(current))||held;
      if(!image)return false;
      const retaining=image===held,view=retaining?held.displayShot:image.shot;
      pose(view,image.aspect);camera.zoom=1;camera.updateProjectionMatrix();image.used=performance.now();
      let crop;
      if(retaining&&(!held.preserveMotion||current.cinema||view.id!==current.id))crop=held.framing;
      else{
        const motion={zoom:1,seconds:11,...current.motion};
        if(framingKey!==current.id){framingKey=current.id;framingAge=0;framing=motionFraming(motion,0);}
        framingAge+=Math.max(0,dt);framing=advanceFraming(framing,null,{...motion,age:framingAge,dt});crop=framing;
        if(retaining)held.framing={...crop};
      }
      cropProjection(camera,crop);copy.uniforms.zoom.value=crop.zoom;copy.uniforms.pan.value.set(crop.x,crop.y);
      copy.uniforms.colorImage.value=image.target.texture;copy.uniforms.depthImage.value=image.target.depthTexture;
      renderer.setRenderTarget(null);renderer.setViewport(0,0,width,height);renderer.clear();
      if(retaining){
        // Cover the new viewport while its own view bakes. Keep the saved
        // projection and crop the edges, including the live people, together.
        const w=Math.max(width,height*image.aspect),h=w/image.aspect;
        renderer.setViewport((width-w)/2,(height-h)/2,w,h);
      }
      renderer.render(quadScene,quadCamera);renderer.render(life,camera);renderer.setViewport(0,0,width,height);
      displayed={...image,displayShot:{...view},framing:{...crop}};
      if(!retaining&&held){pool.release(held.target);held=null;}
      if(restoring&&!retaining){restoring=false;renderer.domElement.dispatchEvent(new Event('mall:renderer-ready'));}
      return true;
    },
    clearArchitecture(){visibility.clear();while(staticRoot.children.length){const o=staticRoot.children[0];o.traverse(child=>{child.geometry?.dispose();if(child.userData.ownedMaterial){child.material.map?.dispose();child.material.bumpMap?.dispose();child.material.dispose();}});staticRoot.remove(o);}invalidate({retain:true});},
    project(x,y,z){return new T.Vector3(x,y,z).project(camera);},
    get shotAge(){return current.cinema?(cinema.shotId===current.id?cinema.age:0):(framingKey===current.id?framingAge:0);},
    get aspect(){return width/height;},get shot(){return current;},get diagnostics(){return{cinema:current.cinema?{...cinema.state,worker:!!cinema.worker,preparing:cinema.pending?.id||null}:null,atmosphere:{amount:atmosphereAmount,color:atmosphereColor.toArray()},cachedShots:cache.size,bakeCount,preparationSeconds,queuedShots:queued.map(s=>s.id),preparingShot:pending?.activate?pending.shot.id:null,prefetchingShot:pending&&!pending.activate?pending.shot.id:null,framing:{...framing},cameraType:camera.isPerspectiveCamera?'perspective':'orthographic',hiddenWalls:[...staticRoot.children].filter(o=>o.userData.kind==='wall'&&!o.visible).length,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,resolution:renderer.getDrawingBufferSize(new T.Vector2()).toArray(),backgroundResolution:displayed?.target?[displayed.target.width,displayed.target.height]:null,quality:{...quality.current,antialias:renderer.getContext().getContextAttributes()?.antialias??false,cache:pool.diagnostics,tileBytes:tileBuffer?tileBuffer.width*tileBuffer.height*12:0,replacingView:!!held}};},
  };
}
