import * as T from '../vendor/three.module.min.js';
import {roofLedLayout} from './roof-led-layout.js';
import {exteriorLedView} from './mall-led-view.js';
import {createExteriorGlass} from './mall-exterior-glass.js';
import {POERUUM_BRAND,POERUUM_LOGO_PATHS,ensurePoeruumFont,drawPoeruumWordmark} from './poeruum-brand.js';

async function roofBrandTexture(bounds){
  await ensurePoeruumFont().catch(()=>{});
  const canvas=document.createElement('canvas'),scale=48;
  canvas.width=Math.round((bounds.x1-bounds.x0)*scale);canvas.height=Math.round((bounds.z1-bounds.z0)*scale);
  const c=canvas.getContext('2d');c.scale(scale,scale);c.translate(-bounds.x0,-bounds.z0);
  // Authored in roof coordinates: the icon and the lettering fit between
  // the two transverse members at z=-2 and z=2.2, facing the entrance.
  c.save();c.translate(-11.95,-1.5);c.scale(.08,.08);
  c.fillStyle=POERUUM_BRAND.green;c.beginPath();c.roundRect(1,1,38,38,11);c.fill();
  c.strokeStyle=POERUUM_BRAND.yellow;c.lineWidth=3;c.lineCap='round';c.lineJoin='round';
  for(const path of POERUUM_LOGO_PATHS)c.stroke(new Path2D(path));c.restore();
  c.fillStyle=POERUUM_BRAND.ink;drawPoeruumWordmark(c,4.2,-7.7,1.35);
  c.font='.92px "Poeruum Manrope",sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillStyle=POERUUM_BRAND.yellow;c.fillText('K A U B A M A J A',.8,4.3);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.NoColorSpace;map.anisotropy=4;map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
  return map;
}

export async function createRoofLed(stage,layout){
  const plan=roofLedLayout(layout),positions=[],bayBounds=[];
  for(const r of plan.panes){
    const p=[[r.x0,plan.height,r.z0],[r.x1,plan.height,r.z0],[r.x1,plan.height,r.z1],[r.x0,plan.height,r.z1]];
    // Reversed winding faces up. The interior retains its own ceiling art.
    for(const i of[0,2,1,0,3,2]){positions.push(...p[i]);bayBounds.push(r.bay.x0,r.bay.z0,r.bay.x1,r.bay.z1);}
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('bayBounds',new T.Float32BufferAttribute(bayBounds,4));geometry.computeBoundingSphere();
  const artwork=await roofBrandTexture(plan.brand),b=plan.brand;
  const uniforms={artwork:{value:artwork},brandBounds:{value:new T.Vector4(b.x0,b.z0,b.x1-b.x0,b.z1-b.z0)}};
  const material=new T.ShaderMaterial({uniforms,transparent:false,side:T.FrontSide,depthWrite:true,toneMapped:false,
    vertexShader:'attribute vec4 bayBounds;varying vec3 worldPoint;varying vec4 bay;void main(){worldPoint=position;bay=bayBounds;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`uniform sampler2D artwork;uniform vec4 brandBounds;varying vec3 worldPoint;varying vec4 bay;
      vec3 linearColor(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
      void main(){
        vec2 world=worldPoint.xz;
        vec2 uv=(world-brandBounds.xy)/brandBounds.zw;
        vec4 mark=texture2D(artwork,vec2(uv.x,1.-uv.y));
        mark.a*=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
        // An opaque satin-metal roof image, with contact shading only at
        // the real structural bays. No transparent dots or additional seams.
        float edge=min(min(world.x-bay.x,bay.z-world.x),min(world.y-bay.y,bay.w-world.y));
        float contact=mix(.88,1.,smoothstep(0.,.42,edge));
        vec3 view=normalize(cameraPosition-worldPoint),reflected=reflect(-view,vec3(0.,1.,0.));
        float sheen=pow(max(0.,dot(reflected,normalize(vec3(-.55,.75,.45)))),8.);
        float grainPhase=world.x*34.+sin(world.y*.8);
        float grain=sin(grainPhase)*.003*(1.-smoothstep(.2,2.,fwidth(grainPhase)));
        vec3 base=vec3(.25,.285,.30)*contact+vec3(.07,.08,.09)*sheen+grain;
        vec3 color=mix(base,mark.rgb*.9,mark.a);
        gl_FragColor=vec4(linearColor(color),1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(geometry,material);mesh.name='Exterior roof LED';mesh.renderOrder=4;mesh.visible=false;stage.life.add(mesh);
  const exteriorGlass=createExteriorGlass(stage,layout),matrix=new T.Matrix4(),frustum=new T.Frustum();
  let active=true,enabled=true,visible=false,disposed=false;
  function update(){
    if(disposed)return;
    matrix.multiplyMatrices(stage.camera.projectionMatrix,stage.camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);
    visible=enabled&&exteriorLedView(stage.shot)&&stage.camera.position.y>plan.height+.02&&frustum.intersectsObject(mesh);mesh.visible=visible;
    exteriorGlass.update(enabled);
  }
  return{update,setPlayback(value){active=!!value;},setEnabled(value){enabled=!!value;},get state(){return{
    source:'poeruum-roof-brand',surface:'satin-metal',ready:true,enabled,visible,active,seconds:0,playing:false,animated:false,
    panes:plan.panes.length,height:plan.height,transparent:false,upwardOnly:true,cafeExcluded:true,drawCalls:Number(visible),videoDecoders:0,exteriorGlass:exteriorGlass.state,cafeGlass:{...exteriorGlass.state,windows:exteriorGlass.state.cafeWindows},
  };},dispose(){disposed=true;stage.life.remove(mesh);geometry.dispose();material.dispose();artwork.dispose();exteriorGlass.dispose();}};
}
