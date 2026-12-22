import {CINEMA_SAMPLING_GLSL} from './mall-cinema-sampling.js';
import * as T from '../vendor/three.module.min.js';
import {backgroundKey,cinemaKey} from './mall-camera-view.js';
import {cinemaPose,cinemaSources} from './mall-cinema.js';
import {geometryFor} from './mall-cinema-worker.js';
const key=cinemaKey;
const cameraFor=(shot,aspect)=>{
  const c=new T.PerspectiveCamera(shot.fov,aspect,.08,400);
  c.position.set(shot.x+shot.offset[0],shot.height+shot.offset[1],shot.z+shot.offset[2]);c.lookAt(shot.x,shot.height,shot.z);c.updateMatrixWorld();return c;
};

const mapMeans=new WeakMap();
function mapMean(texture){
  if(!texture?.image)return null;if(mapMeans.has(texture))return mapMeans.get(texture);
  let mean=null;
  try{const c=document.createElement('canvas');c.width=c.height=16;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(texture.image,0,0,16,16);const data=ctx.getImageData(0,0,16,16).data;
    const sum=[0,0,0];let alpha=0;for(let i=0;i<data.length;i+=4){const a=data[i+3]/255;alpha+=a;for(let k=0;k<3;k++)sum[k]+=data[i+k]*a;}
    if(alpha)mean=new T.Color().setRGB(...sum.map(v=>v/alpha/255),T.SRGBColorSpace);
  }catch{}mapMeans.set(texture,mean);return mean;
}

// Reuse the lit photographs on the actual architectural surfaces. Unlike a
// cropped full-screen image, these triangles retain their real depth, silhouette
// and perspective as the camera travels. Live people, glass and LEDs use the
// same moving camera and ordinary depth testing.
function material(count,masked=false){
  const uniforms={atmosphere:{value:new T.Color(1,1,1)}};
  for(let i=0;i<2;i++){uniforms['color'+i]={value:null};uniforms['depth'+i]={value:null};uniforms['vp'+i]={value:new T.Matrix4()};}
  return new T.ShaderMaterial({uniforms,defines:{SOURCES:count,MASKED:masked?1:0},side:T.DoubleSide,toneMapped:false,vertexColors:true,
    vertexShader:`attribute vec4 anchor0,anchor1;varying vec4 p0,p1;varying vec3 fallback;
      void main(){vec4 p=vec4(position,1.);p0=anchor0;p1=anchor1;fallback=color;gl_Position=projectionMatrix*modelViewMatrix*p;}`,
    fragmentShader:`uniform sampler2D color0,color1,depth0,depth1;uniform vec3 atmosphere;varying vec4 p0,p1;varying vec3 fallback;
      ${CINEMA_SAMPLING_GLSL}
      vec4 viewColor(sampler2D c,sampler2D d,vec4 p){
        if(p.w<=0.)return vec4(0.);
        vec3 ndc=p.xyz/p.w;vec2 uv=ndc.xy*.5+.5;
        if(max(abs(ndc.x),abs(ndc.y))>.995)return vec4(0.);
        return cinemaSample(c,d,uv,p.w);
      }
      void main(){vec4 a=viewColor(color0,depth0,p0);
        #if SOURCES == 2
          if(a.a<.5){vec4 b=viewColor(color1,depth1,p1);if(b.a>a.a)a=b;}
        #endif
        #if MASKED == 1
          if(a.a<.01)discard;
        #endif
        gl_FragColor=vec4((a.a>.01?a.rgb:fallback)*atmosphere,1.);
      }`});
}

export class CinemaRenderer{
  constructor({renderer,architecture,staticRoot,life,cache,aspect,pixelBudget=Infinity,proxyLimit=4,protectedShots=null}){
    Object.assign(this,{renderer,architecture,staticRoot,life,cache,aspect,pixelBudget,proxyLimit,protectedShots});this.proxies=new Map();this.requests=new Map();this.pending=null;this.age=0;this.current=null;
    this.materials=[[material(1),material(1,true)],[material(2),material(2,true)]];this.scene=new T.Scene();this.mesh=new T.Mesh(new T.BufferGeometry(),this.materials[0]);this.mesh.frustumCulled=false;this.scene.add(this.mesh);
    this.target=null;this.sky=new T.Scene();this.resolveScene=new T.Scene();this.resolveCamera=new T.Camera();
    this.resolveMaterial=new T.ShaderMaterial({uniforms:{colorImage:{value:null},depthImage:{value:null}},toneMapped:false,depthWrite:true,depthTest:true,depthFunc:T.AlwaysDepth,
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:'uniform sampler2D colorImage,depthImage;varying vec2 vUv;void main(){vec4 c=texture2D(colorImage,vUv);if(c.a<.5)discard;gl_FragColor=c;gl_FragDepth=texture2D(depthImage,vUv).r;}'});
    this.resolveScene.add(new T.Mesh(new T.PlaneGeometry(2,2),this.resolveMaterial));
    this.serial=0;
    try{
      this.worker=new Worker(new URL('./mall-cinema-worker.js',import.meta.url),{type:'module'});
      this.worker.onmessage=({data})=>{
        const job=this.pending;if(!job||data.token!==job.token)return;
        if(data.error){this.worker.terminate();this.worker=null;job.iterator=geometryFor(this.staticRoot,job.sources);return;}
        const g=new T.BufferGeometry();for(const [name,a]of Object.entries(data.attributes))g.setAttribute(name,new T.BufferAttribute(a.array,a.itemSize));g.setIndex(new T.BufferAttribute(data.index,1));g.groups=data.groups;this.finish(job,g);
      };
      this.worker.onerror=event=>{event.preventDefault();this.worker?.terminate();this.worker=null;if(this.pending)this.pending.iterator=geometryFor(this.staticRoot,this.pending.sources);};
      window.addEventListener('pagehide',()=>this.worker?.terminate());
    }catch{this.worker=null;}
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
  }
  syncScene(){
    const objects=[];
    this.staticRoot.traverse(o=>{
      if(!o.isMesh||Array.isArray(o.material)||o.material.depthWrite===false)return;
      const m=o.material,color=(m.color||new T.Color('#888888')).clone(),mean=mapMean(m.map);if(mean)color.multiply(mean);color.multiplyScalar(mean?1.3:.7);m.userData.cinemaColor=color;
      const attributes={};for(const name of['position','color']){const a=o.geometry.attributes[name];if(a)attributes[name]={array:a.array,itemSize:a.itemSize,normalized:a.normalized};}
      objects.push({attributes,index:o.geometry.index?.array,material:{side:m.side,transparent:m.transparent,alphaTest:m.alphaTest,depthWrite:m.depthWrite},color:color.toArray(),kind:o.userData.kind,matrix:o.matrixWorld.toArray(),instances:o.isInstancedMesh?o.instanceMatrix.array:null,count:o.count});
    });this.worker?.postMessage({type:'scene',objects});
  }
  protectedIds(){return new Set(this.protectedShots?this.protectedShots().filter(s=>s?.cinema).map(key):[this.current]);}
  canPrepare(id){const pinned=this.protectedIds();return this.proxies.has(id)||this.proxies.size<this.proxyLimit||[...this.proxies.keys()].some(id=>!pinned.has(id));}
  finish(job,geometry){
    this.requests.delete(job.id);this.pending=null;
    // Optional lookahead must never replace the displayed or promised camera.
    // This also covers a worker result that became optional while it ran.
    if(!this.canPrepare(job.id)){geometry.dispose();return;}
    const pinned=this.protectedIds();
    if(!this.proxies.has(job.id))while(this.proxies.size>=this.proxyLimit){const old=[...this.proxies.keys()].find(id=>!pinned.has(id));this.proxies.get(old).geometry.dispose();this.proxies.delete(old);}
    this.proxies.get(job.id)?.geometry.dispose();this.proxies.set(job.id,{geometry,sources:job.sources});
  }
  prepareDepthPass(){
    if(!this.depthScene){
      this.depthScene=new T.Scene();this.depthMaterial=new T.ShaderMaterial({uniforms:{source:{value:null},stepSize:{value:new T.Vector2()}},toneMapped:false,depthTest:false,depthWrite:false,
        vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:'uniform sampler2D source;uniform vec2 stepSize;varying vec2 vUv;float distanceAt(vec2 uv){float d=texture2D(source,uv).r;return .08*400./(400.-d*(400.-.08));}void main(){float d=distanceAt(vUv);d=max(d,distanceAt(vUv+stepSize));d=max(d,distanceAt(vUv-stepSize));d=max(d,distanceAt(vUv+vec2(stepSize.x,-stepSize.y)));d=max(d,distanceAt(vUv+vec2(-stepSize.x,stepSize.y)));gl_FragColor=vec4(d,0.,0.,1.);}'});
      this.depthScene.add(new T.Mesh(new T.PlaneGeometry(2,2),this.depthMaterial));
    }
  }
  readDepth(entry){
    const width=320,height=Math.max(64,Math.round(width/this.aspect())),r=this.renderer;
    if(!this.depthTarget||this.depthTarget.width!==width||this.depthTarget.height!==height){this.depthTarget?.dispose();this.depthTarget=new T.WebGLRenderTarget(width,height,{type:T.FloatType,depthBuffer:false});}
    this.prepareDepthPass();
    this.depthMaterial.uniforms.source.value=entry.target.depthTexture;this.depthMaterial.uniforms.stepSize.value.set(.75/width,.75/height);
    const data=new Float32Array(width*height*4),previous=r.getRenderTarget();r.setRenderTarget(this.depthTarget);r.clear();r.render(this.depthScene,this.resolveCamera);
    // Queue a GPU fence instead of blocking the animation on readPixels.
    // Geometry waits for the result; unsupported readback keeps all surfaces.
    const read=r.readRenderTargetPixelsAsync?.(this.depthTarget,0,0,width,height,data);r.setRenderTarget(previous);
    entry.depthPending=!!read;
    entry.depthReady=Promise.resolve(read).then(()=>{
      if(read&&this.cache.get(backgroundKey(entry.shot))===entry&&data.some((v,i)=>i%4===0&&v>.08))entry.cinemaDepth={width,height,data};
    }).catch(()=>{/* Conservative geometry remains valid without a depth map. */}).finally(()=>{entry.depthPending=false;});
  }
  async warm(camera){
    const scene=new T.Scene(),g=new T.PlaneGeometry(1,1);g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(12).fill(1),3));
    g.setAttribute('anchor0',new T.Float32BufferAttribute(new Float32Array(16),4));g.setAttribute('anchor1',g.attributes.anchor0);
    for(const m of this.materials.flat())scene.add(new T.Mesh(g,m));
    // Prepare the depth-read shader before opening the curtain as well, so
    // the first new camera anchor does not compile it during playback.
    this.prepareDepthPass();
    await Promise.all([this.renderer.compileAsync(scene,camera),this.renderer.compileAsync(this.depthScene,this.resolveCamera),this.renderer.compileAsync(this.resolveScene,this.resolveCamera)]);g.dispose();
  }
  request(shot){if(shot.cinema&&!this.proxies.has(key(shot))&&this.pending?.id!==key(shot))this.requests.set(key(shot),shot);}
  ready(shot){return!!shot.cinema&&this.proxies.has(key(shot))&&cinemaSources(shot).every(s=>this.cache.has(backgroundKey(s)));}
  prepareNext(budget=4){
    if(!this.pending){
      const pinned=this.protectedIds();
      for(const [id,shot]of [...this.requests].sort((a,b)=>Number(pinned.has(b[0]))-Number(pinned.has(a[0])))){
        if(this.proxies.has(id)){this.requests.delete(id);continue;}
        if(!this.canPrepare(id))continue;
        if(!cinemaSources(shot).every(s=>{const entry=this.cache.get(backgroundKey(s));return entry&&!entry.depthPending;}))continue;
        const sources=cinemaSources(shot).map(shot=>{const c=cameraFor(shot,this.aspect()),vp=new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);return{shot,vp,depth:this.cache.get(backgroundKey(shot))?.cinemaDepth,eye:c.position.clone(),frustum:new T.Frustum().setFromProjectionMatrix(vp)};});
        this.pending={id,sources,token:++this.serial,iterator:this.worker?null:geometryFor(this.staticRoot,sources)};this.requests.delete(id);
        if(this.worker)this.worker.postMessage({type:'build',token:this.pending.token,sources:sources.map(s=>({shot:s.shot,vp:s.vp.toArray(),eye:s.eye.toArray(),depth:s.depth}))});
        break;
      }
    }
    if(!this.pending||!this.pending.iterator)return;
    const until=performance.now()+budget,job=this.pending;
    do{
      const next=job.iterator.next();if(!next.done)continue;
      this.finish(job,next.value);
      break;
    }while(performance.now()<until);
  }
  async prime(shot){
    await Promise.all(cinemaSources(shot).map(s=>this.cache.get(backgroundKey(s))?.depthReady));
    this.request(shot);while(!this.proxies.has(key(shot))){this.prepareNext(1000);if(!this.pending&&!this.proxies.has(key(shot)))throw Error('Missing cinematic background');if(!this.proxies.has(key(shot)))await new Promise(resolve=>setTimeout(resolve,8));}
  }
  cancel(){this.requests.clear();this.pending=null;}
  restart(){this.shotId=null;this.age=0;}
  reset({preserveMotion=false}={}){this.cancel();for(const p of this.proxies.values())p.geometry.dispose();this.proxies.clear();this.current=null;if(!preserveMotion)this.restart();}
  atmosphere(color){for(const m of this.materials.flat())m.uniforms.atmosphere.value.copy(color);}
  render(shot,dt,camera){
    const id=key(shot),proxy=this.proxies.get(id);if(!proxy)return false;
    if(this.shotId!==shot.id){this.shotId=shot.id;this.age=0;}this.current=id;
    // The edit duration is a cut point, not the end of the camera track.
    this.age+=Math.max(0,dt);
    const position=cinemaPose(shot,this.reduced.matches?shot.duration*.5:this.age);
    camera.clearViewOffset();camera.zoom=1;camera.fov=position.fov;camera.aspect=this.aspect();camera.position.fromArray(position.eye);camera.lookAt(...position.aim);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const mats=this.materials[proxy.sources.length-1];
    proxy.sources.forEach((s,i)=>{const entry=this.cache.get(backgroundKey(s.shot));entry.used=performance.now();for(const mat of mats){mat.uniforms['color'+i].value=entry.target.texture;mat.uniforms['depth'+i].value=entry.target.depthTexture;mat.uniforms['vp'+i].value.copy(s.vp);}});
    this.mesh.geometry=proxy.geometry;this.mesh.material=mats;this.scene.background=this.architecture.background;
    const r=this.renderer,size=r.getDrawingBufferSize(new T.Vector2()),triangles=proxy.geometry.index.count/3;
    const scale=triangles>90000?Math.min(1,Math.sqrt(this.pixelBudget/(size.x*size.y))):1;
    if(scale<.99){
      const w=Math.round(size.x*scale),h=Math.round(size.y*scale);
      if(!this.target||this.target.width!==w||this.target.height!==h){this.target?.dispose();this.target=new T.WebGLRenderTarget(w,h);this.target.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);}
      this.scene.background=null;r.setRenderTarget(this.target);r.setClearAlpha(0);r.clear();r.render(this.scene,camera);r.setClearAlpha(1);
      r.setRenderTarget(null);r.clear();this.sky.background=this.architecture.background;r.render(this.sky,camera);
      this.resolveMaterial.uniforms.colorImage.value=this.target.texture;this.resolveMaterial.uniforms.depthImage.value=this.target.depthTexture;r.render(this.resolveScene,this.resolveCamera);
      this.scene.background=this.architecture.background;
    }else{r.setRenderTarget(null);r.clear();r.render(this.scene,camera);}
    r.render(this.life,camera);
    this.state={kind:shot.cinema.kind,age:this.age,eye:position.eye,aim:position.aim,triangles:proxy.geometry.index.count/3,vertices:proxy.geometry.attributes.position.count,resolution:scale<.99?[this.target.width,this.target.height]:size.toArray(),sources:proxy.sources.length};return true;
  }
}
