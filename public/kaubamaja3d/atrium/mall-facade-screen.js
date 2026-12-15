import * as T from '../vendor/three.module.min.js';
import {facadeScreenBounds} from './facade-screen-layout.js';

// One ordinary H.264 film reuses the homepage's moving Christmas story.
// The LED material provides rear transparency without a second 3D scene.
export async function createFacadeScreen(stage,layout){
  const bounds=facadeScreenBounds(layout.entrance),video=document.createElement('video');
  video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;video.preload='none';
  video.setAttribute('muted','');video.setAttribute('playsinline','');
  const source=new URL('./media/christmas-facade-v4.mp4',import.meta.url).href;
  const poster=await new T.TextureLoader().loadAsync(new URL('./media/christmas-facade-v4.png',import.meta.url).href).catch(()=>{
    const empty=new T.DataTexture(new Uint8Array(16),2,2);empty.needsUpdate=true;return empty;
  });
  poster.colorSpace=T.NoColorSpace;poster.minFilter=poster.magFilter=T.LinearFilter;poster.generateMipmaps=false;
  const movie=new T.VideoTexture(video);movie.colorSpace=T.NoColorSpace;
  const material=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false,
    uniforms:{film:{value:poster},grid:{value:new T.Vector2(486,Math.round(486*bounds.height/bounds.width))}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`uniform sampler2D film;uniform vec2 grid;varying vec2 vUv;
      vec3 linearColor(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
      void main(){
        vec2 uv=clamp(vUv,vec2(.0006),vec2(.9994));
        vec3 color=texture2D(film,uv).rgb;
        vec2 cell=fract(uv*grid)-.5;float radius=length(cell);
        float dotMask=1.-smoothstep(.38-fwidth(radius),.38+fwidth(radius),radius);
        float close=clamp(1.-fwidth(uv.x)*grid.x,0.,1.);
        float dots=mix(.50,dotMask,close);
        float front=gl_FrontFacing?1.:0.;
        // Outward light must dominate the lit interior behind the glass;
        // from the cafe only the faint backs of the LED strips are visible.
        float alpha=mix(dots*.10,mix(.88,.96,dots),front);
        vec3 light=linearColor(color)*mix(.25,1.15,front);
        gl_FragColor=vec4(light,alpha);
        #include <colorspace_fragment>
      }`});
  material.forceSinglePass=true;
  const mesh=new T.Mesh(new T.PlaneGeometry(bounds.width,bounds.height),material);
  mesh.position.set(bounds.x,bounds.y,bounds.z);mesh.name='Transparent facade LED';mesh.renderOrder=5;stage.life.add(mesh);
  const railsGeometry=new T.BufferGeometry(),positions=[];
  for(const y of[-bounds.height/2,bounds.height/2]){
    const g=new T.BoxGeometry(bounds.width+.08,.035,.035).toNonIndexed();g.translate(bounds.x,bounds.y+y,bounds.z-.025);positions.push(...g.attributes.position.array);g.dispose();
  }
  railsGeometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const railMaterial=new T.MeshBasicMaterial({color:'#265344'}),rails=new T.Mesh(railsGeometry,railMaterial);rails.name='Facade LED mounting rails';stage.life.add(rails);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),frustum=new T.Frustum(),matrix=new T.Matrix4();
  let active=true,visible=false,wanted=false,failed=false,disposed=false,starting=false,loaded=false;
  const stop=()=>{wanted=false;video.pause();};
  function sync(){
    const run=active&&visible&&!document.hidden&&!reduced.matches&&!failed&&!disposed;
    if(!run){stop();if(reduced.matches)material.uniforms.film.value=poster;return;}
    wanted=true;
    if(!loaded){loaded=true;video.src=source;}
    if(!video.paused||starting)return;
    starting=true;
    video.play().then(()=>{starting=false;if(!wanted||disposed)video.pause();}).catch(error=>{
      starting=false;if(error.name!=='AbortError'){failed=true;material.uniforms.film.value=poster;}
    });
  }
  const onError=()=>{failed=true;stop();material.uniforms.film.value=poster;};
  const onVisibility=()=>sync();
  video.addEventListener('error',onError);document.addEventListener('visibilitychange',onVisibility);reduced.addEventListener('change',onVisibility);
  function update(){
    if(disposed)return;
    mesh.updateMatrixWorld();matrix.multiplyMatrices(stage.camera.projectionMatrix,stage.camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);
    visible=stage.camera.position.z>bounds.z+.1&&frustum.intersectsObject(mesh);
    sync();
    if(!failed&&!reduced.matches&&video.readyState>=2)material.uniforms.film.value=movie;
  }
  return{update,setPlayback(value){if(active!==value){active=value;sync();}},get state(){return{
    bounds,visible,active,playing:!video.paused,ready:video.readyState>=2,failed,reducedMotion:reduced.matches,
    time:video.currentTime,duration:Number.isFinite(video.duration)?video.duration:null,muted:video.muted,
    decoded:video.getVideoPlaybackQuality?.().totalVideoFrames??0,dropped:video.getVideoPlaybackQuality?.().droppedVideoFrames??0,
    resolution:[video.videoWidth,video.videoHeight],textureVersion:movie.version,drawCalls:2,source:'christmas-facade-v4',
  };},dispose(){
    disposed=true;stop();document.removeEventListener('visibilitychange',onVisibility);reduced.removeEventListener('change',onVisibility);video.removeEventListener('error',onError);
    movie.dispose();video.removeAttribute('src');video.load();poster.dispose();material.dispose();mesh.geometry.dispose();railsGeometry.dispose();railMaterial.dispose();stage.life.remove(mesh,rails);
  }};
}
