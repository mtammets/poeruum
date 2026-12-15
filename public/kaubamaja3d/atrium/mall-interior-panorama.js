import * as T from '../vendor/three.module.min.js';
import {interiorPanoramaLayout} from './interior-panorama-layout.js';
import {INTERIOR_PANORAMA_MEDIA as media} from './interior-panorama-media.js';
import {exteriorLedView} from './mall-led-view.js';
import {createCeiling} from './mall-ceiling.js';
import {LED_SAMPLING_GLSL} from './led-sampling.js';

export async function createInteriorPanorama(stage,layout){
  const plan=interiorPanoramaLayout(layout.upperLevel),positions=[],uvs=[],views=[];
  for(const p of plan.panes){
    const tx=p.nz,tz=-p.nx,half=p.width/2,bottom=p.y-p.height/2,top=p.y+p.height/2;
    const corners=[[p.x-tx*half,bottom,p.z-tz*half],[p.x+tx*half,bottom,p.z+tz*half],[p.x+tx*half,top,p.z+tz*half],[p.x-tx*half,top,p.z-tz*half]];
    const tex=[[p.u0,0],[p.u1,0],[p.u1,1],[p.u0,1]];
    for(const i of[0,1,2,0,2,3]){positions.push(...corners[i]);uvs.push(...tex[i]);}
    views.push({...p,sphere:new T.Sphere(new T.Vector3(p.x,p.y,p.z),Math.hypot(p.width,p.height)/2)});
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geometry.computeBoundingSphere();
  const video=document.createElement('video');video.muted=video.defaultMuted=video.loop=video.playsInline=true;video.preload='none';video.setAttribute('muted','');video.setAttribute('playsinline','');
  const source=new URL(`./media/${media.version}.mp4`,import.meta.url).href;
  const poster=await new T.TextureLoader().loadAsync(new URL(`./media/${media.version}.png`,import.meta.url).href).catch(()=>{
    const empty=new T.DataTexture(new Uint8Array(16),2,2);empty.needsUpdate=true;return empty;
  });
  poster.colorSpace=T.NoColorSpace;poster.minFilter=poster.magFilter=T.LinearFilter;poster.generateMipmaps=false;
  const movie=new T.VideoTexture(video);movie.colorSpace=T.NoColorSpace;
  const material=new T.ShaderMaterial({transparent:true,side:T.FrontSide,depthWrite:false,toneMapped:false,
    uniforms:{film:{value:poster},artworkDepth:{value:0},grid:{value:new T.Vector2(plan.length*20,(plan.panes[0]?.height||5.75)*20)}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`uniform sampler2D film;uniform vec2 grid;uniform float artworkDepth;varying vec2 vUv;
      vec3 linearColor(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
      vec4 sampleLedFilm(vec2 uv){
        float u=fract(uv.x),tile=floor(u*${media.tiles}.);vec2 cell=vec2(mod(tile,${media.columns}.),${media.rows-1}.-floor(tile/${media.columns}.));
        vec2 atlas=(cell*vec2(${media.tileWidth+media.gutter*2}.,${media.height+media.gutter*2}.)+vec2(${media.gutter}.)+vec2(fract(u*${media.tiles}.)*${media.tileWidth}.,clamp(uv.y,0.,1.)*${media.height}.))/vec2(${media.atlasWidth}.,${media.atlasHeight}.);
        return texture2D(film,atlas);
      }
      ${LED_SAMPLING_GLSL}
      void main(){
        vec4 sampleColor=filteredLedFilm(vUv,vec2(${media.width}.,${media.height}.));vec3 color=sampleColor.rgb;
        float luminance=dot(color,vec3(.2126,.7152,.0722));
        float dots=ledCoverage(vUv,grid);
        float strength=smoothstep(.035,.48,luminance);
        float alpha=dots*mix(.015+.76*strength,.26+.70*strength,artworkDepth)*sampleColor.a;
        gl_FragColor=vec4(linearColor(color)*mix(4.4,1.35,artworkDepth),alpha);
        #include <colorspace_fragment>
      }`});
  const ceiling=createCeiling(stage,layout,material,plan);
  const mesh=new T.Mesh(geometry,material);mesh.name='Interior panoramic LED';mesh.renderOrder=4;mesh.visible=false;stage.life.add(mesh);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),frustum=new T.Frustum(),matrix=new T.Matrix4();
  let active=true,visible=false,wanted=false,loaded=false,starting=false,failed=false,disposed=false;
  const stop=()=>{wanted=false;video.pause();};
  function sync(){
    if(!active||(!visible&&!ceiling.visible)||document.hidden||reduced.matches||failed||disposed){stop();if(reduced.matches)material.uniforms.film.value=poster;return;}
    wanted=true;if(!loaded){loaded=true;video.src=source;}
    if(!video.paused||starting)return;starting=true;
    video.play().then(()=>{starting=false;if(!wanted||disposed)video.pause();}).catch(error=>{starting=false;if(error.name!=='AbortError'){failed=true;material.uniforms.film.value=poster;}});
  }
  const onError=()=>{failed=true;stop();material.uniforms.film.value=poster;},onVisibility=()=>sync();
  video.addEventListener('error',onError);document.addEventListener('visibilitychange',onVisibility);reduced.addEventListener('change',onVisibility);
  function update(){
    if(disposed)return;
    ceiling.update();
    matrix.multiplyMatrices(stage.camera.projectionMatrix,stage.camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);
    const eye=stage.camera.position;
    visible=!exteriorLedView(stage.shot)&&views.some(p=>(eye.x-p.x)*p.nx+(eye.z-p.z)*p.nz>.03&&frustum.intersectsSphere(p.sphere));
    mesh.visible=visible;sync();
    const moving=!failed&&!reduced.matches&&video.readyState>=2;
    if(moving)material.uniforms.film.value=movie;
    // Preserve the shaded room's tonal depth; LED gaps remain transparent.
    material.uniforms.artworkDepth.value=moving?Math.max(0,Math.min(1,(video.currentTime-24)*2,(48-video.currentTime)*2)):0;
  }
  return{update,get ceiling(){return{...ceiling.state,active,playing:ceiling.visible&&!video.paused,ready:video.readyState>=2,source:media.version,time:video.currentTime,textureVersion:movie.version,reducedMotion:reduced.matches,failed};},setPlayback(value){if(active!==value){active=value;sync();}},get state(){return{
    source:media.version,panes:views.length,walls:plan.edges.length,perimeter:plan.length,drawCalls:1,
    active,visible,playing:!video.paused,ready:video.readyState>=2,failed,reducedMotion:reduced.matches,muted:video.muted,
    artworkDepth:material.uniforms.artworkDepth.value,time:video.currentTime,duration:Number.isFinite(video.duration)?video.duration:null,resolution:[video.videoWidth,video.videoHeight],textureVersion:movie.version,
    decoded:video.getVideoPlaybackQuality?.().totalVideoFrames??0,dropped:video.getVideoPlaybackQuality?.().droppedVideoFrames??0,
  };},dispose(){
    disposed=true;stop();video.removeEventListener('error',onError);document.removeEventListener('visibilitychange',onVisibility);reduced.removeEventListener('change',onVisibility);
    ceiling.dispose();movie.dispose();video.removeAttribute('src');video.load();poster.dispose();material.dispose();geometry.dispose();stage.life.remove(mesh);
  }};
}
