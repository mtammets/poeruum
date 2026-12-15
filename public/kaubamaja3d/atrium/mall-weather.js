import * as T from '../vendor/three.module.min.js';
import {snowPosition} from './mall-landscape-layout.js';

export function createSnowfall(stage,config){
  const snow=config.snow,flakes=[...snow.flakes,...(snow.overhead||[])],bottoms=[],geometry=new T.BufferGeometry(),positions=[],seeds=[],sizes=[];
  for(const f of flakes){positions.push(f.x,f.phase,f.z);seeds.push(f.seed);sizes.push(f.size);bottoms.push(f.bottom||0);}
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('bottom',new T.Float32BufferAttribute(bottoms,1));
  geometry.setAttribute('flakeSeed',new T.Float32BufferAttribute(seeds,1));geometry.setAttribute('flakeSize',new T.Float32BufferAttribute(sizes,1));
  let elapsed=stage.weather?.state.time||0;
  const uniforms={elapsed:{value:elapsed},top:{value:snow.top},wind:{value:new T.Vector2(snow.wind.x,snow.wind.z)},sway:{value:snow.sway},pixelHeight:{value:1}};
  const material=new T.ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,toneMapped:false,uniforms,
    vertexShader:`uniform float elapsed;uniform float top;uniform vec2 wind;uniform float sway;uniform float pixelHeight;
      attribute float bottom;attribute float flakeSeed;attribute float flakeSize;varying float alpha;
      void main(){vec3 p=position;float span=top-bottom;p.y=top-mod(position.y+elapsed*(.55+flakeSeed*.5),span);
        p.xz+=wind*((top-p.y)/span)+vec2(sin(elapsed*.4+flakeSeed*31.),cos(elapsed*.31+flakeSeed*23.))*sway;
        vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(flakeSize*projectionMatrix[1][1]*pixelHeight/max(1.,-v.z),.75,5.5);
        alpha=smoothstep(bottom+.15,bottom+1.3,p.y)*smoothstep(0.,1.2,top-p.y)*(.30+flakeSeed*.40)*(1.-clamp(-v.z/220.,0.,.65));}`,
    fragmentShader:`varying float alpha;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;
      gl_FragColor=vec4(.82,.89,.97,alpha*(1.-smoothstep(.05,1.,r)));
      #include <colorspace_fragment>
    }`});
  const points=new T.Points(geometry,material);points.name='Outdoor snowfall';points.frustumCulled=false;points.renderOrder=-2;
  stage.life.add(points);const size=new T.Vector2();
  const weather={
    update(dt){elapsed+=Math.max(0,dt);uniforms.elapsed.value=elapsed;uniforms.pixelHeight.value=stage.renderer.getDrawingBufferSize(size).y;},
    dispose(){stage.life.remove(points);geometry.dispose();material.dispose();},
    sample(index){return snowPosition(snow,flakes[index],elapsed);},
    get state(){return{time:elapsed,flakes:flakes.length,overhead:snow.overhead?.length||0,drawCalls:1,top:snow.top,wind:{...snow.wind},clearance:snow.clearance};}
  };
  stage.weather=weather;weather.update(0);return weather;
}
