import * as T from '../vendor/three.module.min.js';
import { LED_COVERAGE_GLSL } from './led-sampling.js';
import { liftLedLayout } from './mall-lift-led-layout.js';
import { DEFAULT_LIFT_LED, parseLiftLedSettings } from './lift-led-settings.js';
import { liftBrandTexture } from './mall-lift-led-brand.js';

// One transparent draw, no video decoder, lights, shadow maps or per-frame
// canvas uploads. The artwork is a continuous folded sculpture on four faces.
export function createLiftLed(stage,lift,{endpoint='/api/mall/lift-led'}={}) {
  const plan=liftLedLayout(lift),positions=[],uv=[],faceUv=[],branding=[];
  for(const pane of plan.panels)for(const i of [0,2,1,0,3,2]){positions.push(...pane.corners[i]);uv.push(...pane.uv[i]);faceUv.push(...pane.faceUv[i]);branding.push(pane.face==='front'?0:1);}
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('faceUv',new T.Float32BufferAttribute(faceUv,2));geometry.setAttribute('branding',new T.Float32BufferAttribute(branding,1));geometry.computeBoundingSphere();
  const empty=new T.DataTexture(new Uint8Array(4),1,1);empty.needsUpdate=true;
  const uniforms={time:{value:0},brand:{value:0},art:{value:empty},primary:{value:new T.Vector3(.13,.42,.29)},accent:{value:new T.Vector3(.84,.65,.38)},grid:{value:new T.Vector2(plan.perimeter*30,plan.height*30)}};
  const material=new T.ShaderMaterial({transparent:true,side:T.FrontSide,depthWrite:false,toneMapped:false,uniforms,
    vertexShader:'attribute vec2 faceUv;attribute float branding;varying vec2 vUv;varying vec2 vFace;varying float vBranding;void main(){vUv=uv;vFace=faceUv;vBranding=branding;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`uniform float time;uniform float brand;uniform sampler2D art;uniform vec3 primary;uniform vec3 accent;uniform vec2 grid;varying vec2 vUv;varying vec2 vFace;varying float vBranding;
      ${LED_COVERAGE_GLSL}
      void main(){
        float angle=6.2831853*(vUv.x-1.75*vUv.y)+time*.25+.58*sin(vUv.y*6.2831853-time*.13);
        float wave=sin(angle),turn=cos(angle),width=.37+.12*sin(vUv.y*9.42478+time*.16);
        float d=abs(wave)/width,aa=max(.008,fwidth(d));
        float body=1.-smoothstep(1.-aa,1.+aa,d);
        float curved=sqrt(max(0.,1.-min(1.,d*d)));
        float spec=pow(max(0.,curved*.76+wave/width*.38),18.);
        float rim=pow(1.-curved,4.)*.35;
        vec3 face=mix(primary,accent,smoothstep(-.2,.25,turn));
        vec3 light=face*(.28+curved*.83)+vec3(1.,.92,.76)*(spec*.9+rim);
        float inner=1.-smoothstep(.10,.16,abs(sin(angle*.5+vUv.y*3.141593+time*.07)));
        vec3 color=mix(vec3(.015,.045,.033)+primary*inner*.16,light,body);
        float strength=.12+body*.88;
        if(brand>.5&&vBranding>.5){
          vec4 ink=texture2D(art,vFace);
          color=mix(color*.66,ink.rgb,ink.a);
          strength=max(strength*.58,ink.a);
        }
        // Same optically open LED mesh as the exterior facade. Bright artwork
        // still transmits over half the scene at normal viewing distances.
        float alpha=ledCoverage(vUv,grid)*(.10+.84*strength);
        gl_FragColor=vec4(clamp(color*1.35,0.,1.),alpha);
      }`});
  material.forceSinglePass=true;
  const mesh=new T.Mesh(geometry,material);mesh.name='Transparent lift LED';mesh.renderOrder=5;stage.life.add(mesh);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),frustum=new T.Frustum(),matrix=new T.Matrix4();
  let settings={...DEFAULT_LIFT_LED},active=true,disposed=false,visible=false,time=0,art=empty,logoLoaded=false;
  let generation=0,timer=null,request=null,loaded=false;
  const color=value=>new T.Vector3(...[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255));
  async function configure(value){
    const next=parseLiftLedSettings(value);
    if(loaded&&JSON.stringify(next)===JSON.stringify(settings))return;
    loaded=true;settings=next;const id=++generation;
    uniforms.brand.value=next.mode==='brand'?1:0;logoLoaded=false;
    uniforms.primary.value.copy(next.mode==='brand'?color(next.primary):new T.Vector3(.13,.42,.29));
    uniforms.accent.value.copy(next.mode==='brand'?color(next.accent):new T.Vector3(.84,.65,.38));
    if(art!==empty)art.dispose();art=empty;uniforms.art.value=empty;
    if(next.mode==='brand'){
      const result=await liftBrandTexture(next);
      if(disposed||id!==generation){result.texture.dispose();return;}
      art=result.texture;uniforms.art.value=art;logoLoaded=result.logoLoaded;
    }
  }
  async function refresh(){
    if(disposed)return;
    if(active&&!document.hidden&&endpoint){
      request=new AbortController();const timeout=setTimeout(()=>request?.abort(),5000);
      try{const response=await fetch(endpoint,{signal:request.signal,credentials:'omit'});if(response.ok)await configure(await response.json());}catch{/* Retain the last valid artwork during an outage. */}
      finally{clearTimeout(timeout);request=null;}
    }
    if(!disposed)timer=setTimeout(refresh,60000+Math.random()*5000);
  }
  void refresh();
  return {
    update(dt){
      if(disposed)return;
      if(active&&!document.hidden&&!reduced.matches)time+=Math.min(.1,Math.max(0,dt));
      uniforms.time.value=reduced.matches?12:time;
      matrix.multiplyMatrices(stage.camera.projectionMatrix,stage.camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);
      visible=settings.mode!=='off'&&plan.panels.length>0&&frustum.intersectsObject(mesh);mesh.visible=visible;
    },
    setPlayback(value){active=!!value;},setSettings:configure,
    get state(){return{mode:settings.mode,revision:settings.revision,brandName:settings.brandName,visible,active,time,loaded,logoLoaded,reducedMotion:reduced.matches,panels:plan.panels.length,triangles:plan.panels.length*2,drawCalls:visible?1:0,videoDecoders:0,height:plan.height};},
    dispose(){disposed=true;generation++;clearTimeout(timer);request?.abort();geometry.dispose();material.dispose();if(art!==empty)art.dispose();empty.dispose();stage.life.remove(mesh);},
  };
}
