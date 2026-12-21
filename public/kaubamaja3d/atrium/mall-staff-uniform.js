import * as T from '../vendor/three.module.min.js';
import {TailoringSurface} from './mall-tailoring-surface.js';
import {coatGeometry} from './mall-person-shapes.js';
import {POERUUM_BRAND,POERUUM_LOGO_PATHS,ensurePoeruumFont,drawPoeruumWordmark} from './poeruum-brand.js';

export const STAFF_UNIFORM=Object.freeze({shirt:POERUUM_BRAND.green,rib:'#214f39',trousers:'#343e3b',shoe:'#30413a',sole:'#b9c3b4',sleeveEnd:.375});

let templates;
export function staffUniformGeometry(){
  templates??=makeGeometry();
  return Object.fromEntries(Object.entries(templates).map(([name,geometry])=>[name,geometry.clone()]));
}

function makeGeometry(){
  const shirt=coatGeometry(),positions=shirt.attributes.position;
  // A straight sewn hem clears the hips and moving thighs.
  for(let i=0;i<positions.count;i++)positions.setY(i,Math.max(.835,positions.getY(i)));
  shirt.computeVertexNormals();
  const material=new T.MeshBasicMaterial(),surface=new TailoringSurface(shirt,material),ray=new T.Raycaster();
  surface.updateMatrixWorld(true);ray.ray.direction.set(0,0,-1);
  const print=(width,y)=>{
    const geometry=new T.PlaneGeometry(width,width/4,32,8),p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),height=p.getY(i)+y;ray.ray.origin.set(x,height,1);
      const hit=ray.intersectObject(surface,false)[0];
      p.setXYZ(i,x,height,hit.point.z+.0015);
    }
    geometry.computeVertexNormals();return geometry;
  };
  const front=print(.36,1.165),back=print(.39,1.185).rotateY(Math.PI);
  surface.dispose();material.dispose();
  return{uniformShirt:shirt,uniformPrint:front,uniformBackPrint:back,
    uniformNeck:new T.TorusGeometry(1,.105,10,40).rotateX(Math.PI/2).scale(.108,.13,.09).translate(0,1.35,0),
    uniformHem:new T.TorusGeometry(1,.02,8,48).rotateX(Math.PI/2).scale(.23,.27,.159).translate(0,.841,0),
    uniformCuff:new T.TorusGeometry(.088,.006,8,28).rotateX(Math.PI/2)};
}

export function staffPrintMaterial(){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
  const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const material=new T.MeshLambertMaterial({map,transparent:true,alphaTest:.1,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  let disposed=false;
  const paint=()=>{
    if(disposed)return;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.save();ctx.translate(6,0);ctx.scale(6.4,6.4);ctx.strokeStyle=POERUUM_BRAND.yellow;ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';
    for(const path of POERUUM_LOGO_PATHS)ctx.stroke(new Path2D(path));
    ctx.restore();ctx.fillStyle=POERUUM_BRAND.ink;drawPoeruumWordmark(ctx,200,225,198);map.needsUpdate=true;
  };
  paint();ensurePoeruumFont().then(paint).catch(()=>{});
  material.addEventListener('dispose',()=>{disposed=true;map.dispose();});
  return material;
}
