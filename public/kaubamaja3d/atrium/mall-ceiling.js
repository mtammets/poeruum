import * as T from '../vendor/three.module.min.js';
import {ceilingLayout} from './mall-ceiling-layout.js';
import {exteriorLedView} from './mall-led-view.js';

// The ceiling uses the window LED's actual film, transparency and point pitch.
// One additional surface shares the already decoded frame; it has no player.
export function createCeiling(stage,layout,sourceMaterial,panorama){
  const plan=ceilingLayout(layout),positions=[],uvs=[],height=panorama.panes[0]?.height||5.75;
  const anchor=panorama.edges[0],origin=(anchor.a.x+anchor.b.x)/2;
  for(const r of plan.rectangles){
    const corners=[[r.x0,plan.height,r.z0],[r.x1,plan.height,r.z0],[r.x1,plan.height,r.z1],[r.x0,plan.height,r.z1]];
    for(const i of[0,1,2,0,2,3]){
      const p=corners[i];positions.push(...p);
      // Preserve the artwork's physical proportions and LED spacing. Repeat
      // its height across the roof instead of stretching a narrow film square.
      uvs.push((p[0]-origin+anchor.offset+anchor.length/2)/panorama.length,(plan.bounds.z1-p[2])/height);
    }
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geometry.computeBoundingSphere();
  const material=sourceMaterial.clone();
  material.uniforms.film=sourceMaterial.uniforms.film;material.uniforms.artworkDepth=sourceMaterial.uniforms.artworkDepth;
  // Derivatives are taken before wrapping, so row boundaries cannot flash.
  material.fragmentShader=material.fragmentShader.replace('clamp(uv.y,0.,1.)','fract(uv.y)');
  const mesh=new T.Mesh(geometry,material);mesh.name='Ceiling panoramic LED';mesh.renderOrder=4;mesh.visible=false;stage.life.add(mesh);
  const matrix=new T.Matrix4(),frustum=new T.Frustum();let visible=false;
  return{update(){
    matrix.multiplyMatrices(stage.camera.projectionMatrix,stage.camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);
    visible=!exteriorLedView(stage.shot)&&stage.camera.position.y<plan.height-.02&&frustum.intersectsObject(mesh);mesh.visible=visible;
  },get visible(){return visible;},get state(){return{visible,transparent:material.transparent,depthWrite:material.depthWrite,sharedVideo:true,area:plan.area,rectangles:plan.rectangles.length,height:plan.height,drawCalls:1,videoDecoders:0};},dispose(){stage.life.remove(mesh);material.dispose();geometry.dispose();}};
}
