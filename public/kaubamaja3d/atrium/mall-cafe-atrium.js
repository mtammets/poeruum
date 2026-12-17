import {CAFE_FLOOR} from './mall-cafe-layout.js';

// A broad roof rises gently toward the mountain windows. Its front edge meets
// the centre's roofline, keeping the cafe part of the building's low silhouette.
export const CAFE_ATRIUM_FRONT=CAFE_FLOOR+5.6,CAFE_ATRIUM_TOP=CAFE_FLOOR+9.4;
export const cafeAtriumBounds=cafe=>({...cafe.bounds,x0:cafe.bounds.x0-.4});
export function cafeAtriumHeight(cafe,z){
  const b=cafeAtriumBounds(cafe),amount=Math.max(0,Math.min(1,(b.z1-z)/(b.z1-b.z0)));
  return CAFE_ATRIUM_FRONT+(CAFE_ATRIUM_TOP-CAFE_ATRIUM_FRONT)*amount;
}

export function cafeAtriumWallSegments(wall,cafe){
  const b=cafeAtriumBounds(cafe),along=wall.axis==='x'?[b.x0,b.x1]:[b.z0,b.z1];
  const across=wall.axis==='x'?[b.z0,b.z1]:[b.x0,b.x1];
  const cuts=[wall.start,...along.filter(v=>v>wall.start+.001&&v<wall.end-.001),wall.end].sort((a,b)=>a-b);
  return cuts.slice(1).map((end,i)=>{
    const start=cuts[i],mid=(start+end)/2;
    return{...wall,start,end,raised:wall.line>=across[0]-.001&&wall.line<=across[1]+.001&&mid>along[0]&&mid<along[1]};
  });
}

// Where the tall room meets a lower wing, glazing begins at that wing's roof.
// External walls already extend from the cafe floor to the tall roof.
export function cafeClerestoryWalls(layout){
  const b=cafeAtriumBounds(layout.cafe),edges=[
    {axis:'x',line:b.z0,start:b.x0,end:b.x1,nx:0,nz:1},
    {axis:'x',line:b.z1,start:b.x0,end:b.x1,nx:0,nz:-1},
    {axis:'z',line:b.x0,start:b.z0,end:b.z1,nx:1,nz:0},
    {axis:'z',line:b.x1,start:b.z0,end:b.z1,nx:-1,nz:0}
  ];
  return edges.flatMap(edge=>{
    const existing=layout.upper.shell.walls.filter(w=>w.axis===edge.axis&&Math.abs(w.line-edge.line)<.001);
    const cuts=[...new Set([edge.start,edge.end,...existing.flatMap(w=>[w.start,w.end]).filter(v=>v>edge.start&&v<edge.end)])].sort((a,b)=>a-b);
    return cuts.slice(1).flatMap((end,i)=>{
      const start=cuts[i],mid=(start+end)/2;
      return existing.some(w=>mid>w.start&&mid<w.end)?[]:[{...edge,start,end,raised:true}];
    });
  });
}
