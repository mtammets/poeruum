import {roofLayout} from './mall-upper-architecture.js';

export function ceilingLayout(layout){
  const roof=roofLayout(layout),rectangles=roof.skylights,panes=roof.panes;
  const bounds={x0:Math.min(...rectangles.map(r=>r.x0)),x1:Math.max(...rectangles.map(r=>r.x1)),z0:Math.min(...rectangles.map(r=>r.z0)),z1:Math.max(...rectangles.map(r=>r.z1))};
  return{rectangles,panes,bounds,bays:new Set(panes.map(p=>p.bayId)).size,height:roof.glassHeight-.005,area:rectangles.reduce((sum,r)=>sum+(r.x1-r.x0)*(r.z1-r.z0),0)};
}
