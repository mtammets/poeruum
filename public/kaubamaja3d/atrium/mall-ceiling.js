import * as T from '../vendor/three.module.min.js';
import {ceilingLayout} from './mall-ceiling-layout.js';
import {ceilingFrame,CEILING_CYCLE,CEILING_SCENES} from './mall-ceiling-program.js';
import {ceilingTextures} from './mall-ceiling-textures.js';
import {exteriorLedView} from './mall-led-view.js';
import {LED_COVERAGE_GLSL} from './led-sampling.js';

// A virtual architectural ceiling on transparent LED glass. Its own small
// material textures never start another video decoder or copy a window ad.
export function createCeiling(stage,layout){
  const plan=ceilingLayout(layout),positions=[];
  // Match each glass pane; mullions stay in front of the LED, never under it.
  for(const r of plan.panes){const p=[[r.x0,plan.height,r.z0],[r.x1,plan.height,r.z0],[r.x1,plan.height,r.z1],[r.x0,plan.height,r.z1]];for(const i of[0,1,2,0,2,3])positions.push(...p[i]);}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.computeBoundingSphere();
  const gains=[1.12,1.05,1.05,1.10].map(value=>new T.Vector2(value,Math.pow(value,1/2.4)));
  const maps=ceilingTextures(),uniforms={wood:{value:maps.wood},coffers:{value:maps.coffers},clouds:{value:maps.clouds},time:{value:0},roofHeight:{value:plan.height},displayGain:{value:gains[0]},style:{value:0},progress:{value:0},leaving:{value:0},bounds:{value:new T.Vector4(plan.bounds.x0,plan.bounds.z0,plan.bounds.x1-plan.bounds.x0,plan.bounds.z1-plan.bounds.z0)}};
  const material=new T.ShaderMaterial({uniforms,transparent:true,side:T.FrontSide,depthWrite:false,toneMapped:false,
    vertexShader:'varying vec2 world;void main(){world=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`uniform sampler2D wood;uniform sampler2D coffers;uniform sampler2D clouds;uniform float time;uniform float roofHeight;uniform vec2 displayGain;uniform float style;uniform float progress;uniform float leaving;uniform vec4 bounds;varying vec2 world;
      ${LED_COVERAGE_GLSL}
      void main(){
        vec2 q=(world-bounds.xy)/bounds.zw;
        vec2 order=mix(q,1.-q,leaving);
        vec3 color;float reveal=1.;
        if(style<.5){
          color=texture2D(wood,world/3.2).rgb;
          float local=clamp((progress-.28*order.y-.12*order.x)/.6,0.,1.);
          float strip=abs(fract(world.x/.4)-.5),aa=max(.008,fwidth(world.x/.4)*.5);
          reveal=1.-smoothstep(local*.51-aa,local*.51+aa,strip);
        }else if(style<1.5){
          color=texture2D(coffers,world/2.4).rgb;
          vec2 cell=world/2.4,part=abs(fract(cell)-.5);
          float rank=fract(dot(floor(cell),vec2(.17,.31)));
          float local=clamp((progress-.25*rank-.15*order.y)/.6,0.,1.);
          float aa=max(.008,max(fwidth(cell.x),fwidth(cell.y))*.5);
          reveal=1.-smoothstep(local*.51-aa,local*.51+aa,max(part.x,part.y));
        }else{
          vec3 ray=normalize(vec3(world.x,roofHeight,world.y)-cameraPosition);
          vec2 skyUv=ray.xz/max(.12,ray.y)*.14;
          float cloud=texture2D(clouds,skyUv+vec2(time*.0009,time*.00025)).a;
          float sunDot=dot(ray,normalize(vec3(-.55,.24,-.80)));
          float sun=smoothstep(.9982,.9994,sunDot),glow=max(0.,(sunDot-.91)/.09),halo=.16*glow*glow*glow;
          float skyHeight=smoothstep(0.,.85,ray.y);
          if(style<2.5){color=mix(vec3(.46,.76,.96),vec3(.17,.43,.78),skyHeight);color=mix(color,vec3(.96,.97,.94),cloud*.8);color+=vec3(1.,.86,.55)*(sun*.85+halo);}
          else{color=mix(vec3(.96,.59,.35),vec3(.31,.28,.52),skyHeight);color=mix(color,vec3(.95,.77,.62),cloud*.65);color+=vec3(1.,.61,.3)*(sun*.7+halo);}
          float sweep=order.x*.38+order.y*.62+cloud*.09;
          reveal=smoothstep(sweep-.12,sweep+.12,progress*1.35-.17);
        }
        if(progress<=.001)discard;
        if(progress>=.999)reveal=1.;
        float dots=ledCoverage(world,vec2(120.));
        // Same optical coverage as the windows' architectural scenes: LED
        // gaps always reveal the real sky, including while a scene is held.
        float strength=smoothstep(.035,.48,dot(color,vec3(.2126,.7152,.0722)));
        // This overlay renders directly to the sRGB display. Combining its
        // decode, exposure and encode avoids six per-pixel powers on the Pi.
        vec3 displayColor=mix(color*displayGain.x,(color+.055)*displayGain.y-.055,step(vec3(.04045),color));
        gl_FragColor=vec4(displayColor,dots*(.26+.70*strength)*reveal);
      }`});
  const mesh=new T.Mesh(geometry,material);mesh.name='Architectural LED ceiling';mesh.renderOrder=4;mesh.visible=false;stage.life.add(mesh);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),matrix=new T.Matrix4(),frustum=new T.Frustum();
  let active=true,elapsed=0,mode='auto',visible=false,current=ceilingFrame(0);
  const tint=new T.Color(),tones=[new T.Color().setRGB(1.08,.96,.80),new T.Color().setRGB(1.02,1.02,.96),new T.Color().setRGB(.91,1.02,1.10),new T.Color().setRGB(1.08,.89,.76)];
  function update(dt){
    if(active&&!document.hidden&&!reduced.matches)elapsed+=Math.min(.16,Math.max(0,dt));
    const selected=reduced.matches&&mode==='auto'?'off':mode;
    current=selected==='auto'?ceilingFrame(elapsed):{scene:selected,index:CEILING_SCENES.indexOf(selected)-1,level:selected==='off'?0:1,progress:selected==='off'?0:1,leaving:false};
    uniforms.time.value=elapsed;uniforms.style.value=current.index;uniforms.progress.value=current.progress;uniforms.leaving.value=Number(current.leaving);uniforms.displayGain.value=gains[Math.max(0,current.index)];
    matrix.multiplyMatrices(stage.camera.projectionMatrix,stage.camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);
    const interior=!exteriorLedView(stage.shot);
    visible=interior&&current.level>0&&stage.camera.position.y<plan.height-.02&&frustum.intersectsObject(mesh);mesh.visible=visible;
    tint.copy(tones[Math.max(0,current.index)]);stage.setAtmosphere?.(tint,interior?current.level*.65:0);
  }
  return{update,setPlayback(value){active=value;},setMode(value){if(value==='auto'||CEILING_SCENES.includes(value))mode=value;},seek(seconds){if(Number.isFinite(seconds))elapsed=Math.max(0,seconds);},get state(){return{...current,mode,seconds:elapsed,cycle:CEILING_CYCLE,visible,active,transparent:true,depthWrite:false,sharedVideo:false,source:'architectural-ceiling',area:plan.area,rectangles:plan.rectangles.length,panes:plan.panes.length,height:plan.height,drawCalls:visible?1:0,videoDecoders:0,reducedMotion:reduced.matches};},dispose(){stage.setAtmosphere?.(tint,0);stage.life.remove(mesh);material.dispose();geometry.dispose();maps.dispose();}};
}
