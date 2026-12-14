import * as T from '../vendor/three.module.min.js';

// Clear panes need a tint and a grazing reflection. Computing layered PBR
// lighting for every overlapping window exceeded the Pi's live-frame budget.
export function glassMaterial({color='#9ebbb3',opacity=.035,reflection=.075}={}){
  const material=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false,
    uniforms:{tint:{value:new T.Color(color)},opacity:{value:opacity},reflection:{value:reflection}},
    vertexShader:`varying vec3 worldPoint;varying vec3 worldNormal;
      void main(){vec4 p=vec4(position,1.0);vec3 n=normal;
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
        #endif
        vec4 world=modelMatrix*p;worldPoint=world.xyz;worldNormal=normalize(mat3(modelMatrix)*n);
        gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:`uniform vec3 tint;uniform float opacity;uniform float reflection;varying vec3 worldPoint;varying vec3 worldNormal;
      void main(){float grazing=1.0-abs(dot(normalize(worldNormal),normalize(cameraPosition-worldPoint)));
        float amount=grazing*grazing*grazing;
        gl_FragColor=vec4(mix(tint,vec3(.62,.72,.69),amount),opacity+reflection*amount);
        #include <colorspace_fragment>
      }`});
  material.forceSinglePass=true;return material;
}
