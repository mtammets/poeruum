import * as T from '../vendor/three.module.min.js';
import {TailoringSurface} from './mall-tailoring-surface.js';
import {coatGeometry,hairGeometry} from './mall-person-shapes.js';

export const VISITOR_MESH_COUNTS=Object.freeze({
  visitorCoat:1,visitorShirt:1,visitorLapel:1,visitorCoatLapel:1,visitorCollar:1,
  visitorCardigan:1,visitorJacket:1,visitorPockets:1,visitorKnitNeck:1,
  visitorKnitHem:1,visitorScarf:1,visitorScarfEnd:1,visitorHairBob:1,
});

let templates;
export function visitorWardrobeGeometry(){
  templates??=makeGeometry();
  return Object.fromEntries(Object.entries(templates).map(([name,geometry])=>[name,geometry.clone()]));
}

function makeGeometry(){
  const jacket=coatGeometry(),coat=jacket.clone(),positions=coat.attributes.position;
  for(let i=0;i<positions.count;i++){
    const y=positions.getY(i),flare=Math.max(0,Math.min(1,(.94-y)/.205));
    positions.setXYZ(i,positions.getX(i)*(1+flare*.12),y<.82?.82+(y-.82)*2.65:y,positions.getZ(i)*(1+flare*.25));
  }
  coat.computeVertexNormals();
  const material=new T.MeshBasicMaterial(),ray=new T.Raycaster();
  const bodies=new Map([jacket,coat].map(g=>{const mesh=new TailoringSurface(g,material);mesh.updateMatrixWorld(true);return[g,mesh];}));
  const panel=(body,outlines,offset=.009)=>{
    const vertices=[],indices=[];
    const vertex=p=>{
      ray.ray.origin.set(p.x,p.y,1);ray.ray.direction.set(0,0,-1);
      const hit=ray.intersectObject(bodies.get(body),false)[0];
      if(!hit)throw Error(`Visitor fabric misses body at ${p.x}, ${p.y}`);
      vertices.push(p.x,p.y,hit.point.z+offset);indices.push(indices.length);
    };
    const triangle=(a,b,c,level)=>{
      if(!level){vertex(a);vertex(b);vertex(c);return;}
      const ab=a.clone().lerp(b,.5),bc=b.clone().lerp(c,.5),ca=c.clone().lerp(a,.5);
      triangle(a,ab,ca,level-1);triangle(ab,b,bc,level-1);triangle(ca,bc,c,level-1);triangle(ab,bc,ca,level-1);
    };
    for(const outline of outlines){
      const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y))),flat=new T.ShapeGeometry(shape),p=flat.attributes.position;
      for(let i=0;i<flat.index.count;i+=3)triangle(
        new T.Vector3().fromBufferAttribute(p,flat.index.getX(i)),
        new T.Vector3().fromBufferAttribute(p,flat.index.getX(i+1)),
        new T.Vector3().fromBufferAttribute(p,flat.index.getX(i+2)),3);
      flat.dispose();
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return g;
  };
  const mirror=points=>[-1,1].map(side=>points.map(([x,y])=>[x*side,y]));
  const shirt=[[[-.078,1.33],[.078,1.33],[.105,1.265],[.067,.81],[-.067,.81],[-.105,1.265]]];
  const lapel=mirror([[.065,1.33],[.18,1.285],[.142,1.225],[.117,1.24],[.158,1.19],[.018,1.01],[.083,1.265]]);
  const coatLapel=mirror([[.064,1.33],[.188,1.28],[.15,1.21],[.119,1.225],[.166,1.165],[.03,.96],[.08,1.265]]);
  const pieces={
    visitorCoat:coat,
    visitorShirt:panel(jacket,shirt,.009),
    visitorLapel:panel(jacket,lapel,.018),
    visitorCoatLapel:panel(coat,coatLapel,.019),
    visitorCollar:panel(jacket,mirror([[.008,1.335],[.09,1.335],[.102,1.28],[.05,1.25]]),.028),
    visitorCardigan:panel(jacket,mirror([[.08,1.33],[.104,1.28],[.015,1.03],[.015,.80],[.042,.80],[.042,1.025],[.13,1.28]]),.017),
    visitorJacket:panel(jacket,mirror([[.073,1.33],[.093,1.29],[.093,.80],[.064,.80],[.064,1.29],[.053,1.33]]),.017),
    visitorPockets:panel(jacket,mirror([[.085,.955],[.192,.935],[.19,.914],[.084,.933]]),.014),
    visitorKnitNeck:new T.TorusGeometry(.098,.018,8,32).rotateX(Math.PI/2).scale(1,1,.84).translate(0,1.335,0),
    visitorKnitHem:new T.TorusGeometry(.213,.015,8,40).rotateX(Math.PI/2).scale(1,.7,.68).translate(0,.775,0),
    visitorScarf:new T.TorusGeometry(.112,.032,10,36).rotateX(Math.PI/2).scale(1,1.2,.9).translate(0,1.325,.005),
    visitorScarfEnd:panel(coat,[[[-.055,1.32],[.021,1.32],[.053,.98],[-.03,.97]]],.035),
  };
  const hair=hairGeometry(),hairPositions=hair.attributes.position;
  for(let i=0;i<hairPositions.count;i++){
    const x=hairPositions.getX(i),y=hairPositions.getY(i),z=hairPositions.getZ(i);
    const lower=Math.max(0,Math.min(1,(.15-y)/.2)),back=Math.max(0,Math.min(1,(.20-z)/.16));
    hairPositions.setXYZ(i,x*(1+.025*lower),y-.16*lower*back,z*(1+.035*lower));
  }
  hair.computeVertexNormals();pieces.visitorHairBob=hair;
  for(const body of bodies.values())body.dispose();
  jacket.dispose();material.dispose();return pieces;
}

export function drawVisitorWardrobe({look,breath,sit,bodyPiece}){
  const coat=look.kind==='coat',fold=coat?1-.18*sit:1,offset=1.34*(1-fold);
  const garment=(key,color)=>bodyPiece(key,0,breath+offset,0,1,fold,1,color);
  const button=(x,y)=>bodyPiece('ball',x,breath+offset+y*fold,.184,.011,.011,.005,look.trim);
  if(look.kind==='blazer'||coat){
    garment('visitorShirt',look.inner);
    garment(coat?'visitorCoatLapel':'visitorLapel',look.trim);
    if(!coat)garment('visitorCollar',look.inner);
    garment('visitorPockets',look.trim);
    for(const y of coat?[1.04,.92,.80]:[.97,.87]){
      if(coat){button(-.055,y);button(.055,y);}else button(.025,y);
    }
  }else if(look.kind==='knit'){
    garment('visitorKnitNeck',look.trim);garment('visitorKnitHem',look.trim);
    if(look.collar)garment('visitorCollar',look.inner);
  }else{
    garment('visitorShirt',look.inner);
    garment(look.kind==='cardigan'?'visitorCardigan':'visitorJacket',look.trim);
    if(look.kind==='overshirt')garment('visitorCollar',look.outer);
    if(look.kind==='cardigan')garment('visitorKnitHem',look.trim);
    garment('visitorPockets',look.trim);
    for(const y of[1.02,.92,.82])button(look.kind==='cardigan'?.025:.075,y);
  }
  if(look.scarf){garment('visitorScarf',look.scarf);garment('visitorScarfEnd',look.scarf);}
}
