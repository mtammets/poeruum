import {buildUpperLevel} from './mall-upper-level.js';
import {roofStructure} from './mall-roof-layout.js';
import {cafeAtriumHeight} from './mall-cafe-atrium.js';

// Reuse the actual glazing, including tapered side panes. The exterior skin
// sits 12 mm outside the glass, within the existing mullion depth.
export function exteriorGlassLayout(layout){
  const upper=layout.upperLevel||buildUpperLevel(layout,{box(){},glassPanel(){}}),roof=roofStructure(layout),panes=[],offset=.012;
  function add(points,normal,kind,cafe){
    const length=Math.hypot(...normal),n=normal.map(v=>v/length);
    const p=points.map(point=>point.map((v,i)=>v+n[i]*offset));
    const a=p[1].map((v,i)=>v-p[0][i]);
    const product=point=>{const b=point.map((v,i)=>v-p[0][i]);return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];};
    let cross=product(p[2]);if(Math.hypot(...cross)<1e-8)cross=product(p[3]);
    const indices=cross.reduce((sum,v,i)=>sum+v*n[i],0)>=0?[0,1,2,0,2,3]:[0,2,1,0,3,2];
    panes.push({points:p,normal:n,indices,kind,cafe});
  }
  for(const p of upper.panes){
    const bottom=p.y-p.height/2,top=p.y+p.height/2,w=p.width/2;
    const points=p.points||(p.wall.axis==='x'?[[p.x-w,bottom,p.z],[p.x+w,bottom,p.z],[p.x+w,top,p.z],[p.x-w,top,p.z]]:
      [[p.x,bottom,p.z-w],[p.x,bottom,p.z+w],[p.x,top,p.z+w],[p.x,top,p.z-w]]);
    add(points,[-p.wall.nx,0,-p.wall.nz],'window',!!p.wall.raised);
  }
  if(roof.atrium){
    const a=roof.atrium,slope=(a.height-a.frontHeight)/(a.z1-a.z0),lift=roof.glassHeight-roof.height;
    for(const p of a.panes)add([[p.x0,p.z0],[p.x1,p.z0],[p.x1,p.z1],[p.x0,p.z1]].map(([x,z])=>[x,cafeAtriumHeight(layout.cafe,z)+lift,z]),[0,1,slope],'roof',true);
  }
  return{panes,offset};
}
