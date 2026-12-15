import {joinedRectangles} from './mall-upper-layout.js';
import {UPPER_TOP} from './mall-upper-level.js';

export function ceilingLayout(layout){
  const rectangles=joinedRectangles(layout.upper.shell.rectangles);
  const bounds={x0:Math.min(...rectangles.map(r=>r.x0)),x1:Math.max(...rectangles.map(r=>r.x1)),z0:Math.min(...rectangles.map(r=>r.z0)),z1:Math.max(...rectangles.map(r=>r.z1))};
  return{rectangles,bounds,height:UPPER_TOP+.025,area:rectangles.reduce((sum,r)=>sum+(r.x1-r.x0)*(r.z1-r.z0),0)};
}
