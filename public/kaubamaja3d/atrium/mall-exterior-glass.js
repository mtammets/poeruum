import * as T from '../vendor/three.module.min.js';
import {exteriorGlassLayout} from './exterior-glass-layout.js';
import {exteriorLedView} from './mall-led-view.js';

// A glass-look LED image on the outward face only. Reflect the existing sky
// rather than introducing another landscape or a new pattern of window frames.
export function createExteriorGlass(stage,layout,{cafeOnly=false}={}){
  const plan=exteriorGlassLayout(layout),positions=[],normals=[];
  if(cafeOnly)plan.panes=plan.panes.filter(p=>p.cafe);
  for(const p of plan.panes)for(const i of p.indices){positions.push(...p.points[i]);normals.push(...p.normal);}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geometry.computeBoundingSphere();
  const sky=stage.architecture?.background,hasSky=!!sky?.isTexture;
  const material=new T.ShaderMaterial({transparent:true,side:T.FrontSide,depthWrite:false,toneMapped:false,
    uniforms:{sky:{value:hasSky?sky:null},hasSky:{value:hasSky?1:0}},
    vertexShader:'varying vec3 worldPoint;varying vec3 outward;void main(){vec4 p=modelMatrix*vec4(position,1.);worldPoint=p.xyz;outward=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:`uniform sampler2D sky;uniform float hasSky;varying vec3 worldPoint;varying vec3 outward;
      void main(){
        vec3 normal=normalize(outward),view=normalize(cameraPosition-worldPoint),ray=reflect(-view,normal);
        float grazing=pow(1.-max(0.,dot(normal,view)),4.);
        vec2 uv=vec2(atan(ray.z,ray.x)*.159154943+.5,asin(clamp(ray.y,-1.,1.))*.318309886+.5);
        vec3 reflection=hasSky>.5?texture2D(sky,uv).rgb:mix(vec3(.18,.22,.30),vec3(.05,.10,.18),max(0.,ray.y));
        float highlight=pow(max(0.,dot(ray,normalize(vec3(-.6,.45,.65)))),24.);
        vec3 tint=mix(vec3(.22,.34,.39),reflection,.65)+vec3(.10,.12,.14)*highlight;
        gl_FragColor=vec4(tint,.32+.33*grazing+.08*highlight);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(geometry,material);mesh.name=cafeOnly?'Cafe exterior glass LED':'Upper exterior glazing';
  // Glass is below the facade movie (order 5), so its reflection cannot wash
  // out the Christmas programme. The existing frames still occlude both.
  mesh.renderOrder=3;mesh.visible=false;stage.life.add(mesh);
  const matrix=new T.Matrix4(),frustum=new T.Frustum();let visible=false;
  return{update(enabled=true){
    matrix.multiplyMatrices(stage.camera.projectionMatrix,stage.camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);
    visible=enabled&&exteriorLedView(stage.shot)&&frustum.intersectsObject(mesh);mesh.visible=visible;
  },get state(){return{visible,transparent:true,outwardOnly:true,windows:plan.panes.filter(p=>p.kind==='window').length,roofPanes:plan.panes.filter(p=>p.kind==='roof').length,mainWindows:plan.panes.filter(p=>p.kind==='window'&&!p.cafe).length,cafeWindows:plan.panes.filter(p=>p.kind==='window'&&p.cafe).length,
    reflection:hasSky?'existing-sky':'sky-gradient',drawCalls:Number(visible),videoDecoders:0,animated:false};},dispose(){stage.life.remove(mesh);geometry.dispose();material.dispose();}};
}
