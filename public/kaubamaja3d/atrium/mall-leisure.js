import {toWorld,toLocal,walkable,nearbyShops} from './mall-layout.js';
import {cornerContains} from './mall-corner-layout.js';
export const deviceType=value=>['mobile','tablet','desktop'].includes(value)?value:null;
export const smooth=value=>{const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);};
const seatsCache=new WeakMap(),stopsCache=new WeakMap();
export function loungeSeats(layout){
  if(seatsCache.has(layout))return seatsCache.get(layout);
  const g=layout.garden;
  const seats=Array.from({length:6},(_,i)=>{
    const angle=Math.PI/6+i*Math.PI/3,s=Math.sin(angle),c=Math.cos(angle);
    return{id:'lounge-'+i,x:g.x+(g.rx+.82)*s,z:g.z+(g.rz+.82)*c,angle,
      hip:{x:g.x+(g.rx-.16)*s,z:g.z+(g.rz-.16)*c},height:.52};
  });seatsCache.set(layout,seats);return seats;
}
export function browsingStops(layout){
  if(stopsCache.has(layout))return stopsCache.get(layout);
  const stops=[];
  for(const s of layout.shops){
    const meta={storeId:s.id,zone:s.wing,kind:s.status==='open'?'window':'passage'};
    if(s.corner){
      for(const [i,w] of s.corner.walls.entries())if(w.glass&&w.end-w.start>1.5){
        for(const t of[.3,.7])for(const side of[-1,1]){
          const along=w.start+(w.end-w.start)*t,x=w.axis==='x'?along:w.line,z=w.axis==='x'?w.line:along;
          const nx=w.axis==='x'?0:side,nz=w.axis==='x'?side:0;
          stops.push({...meta,id:s.id+':glass:'+i+':'+t+':'+side,x:x+nx*1.65,z:z+nz*1.65,
            tangent:{x:w.axis==='x'?1:0,z:w.axis==='x'?0:1},look:{x:x-nx*1.2,z:z-nz*1.2}});
        }
      }
    }else for(const side of[-1,1])for(const depth of[1.55,2.7]){
      stops.push({...meta,id:s.id+':'+side+':'+depth,...toWorld(s,side*2.05,depth),
        tangent:{x:Math.cos(s.angle),z:-Math.sin(s.angle)},look:toWorld(s,side*1.8,-1.7)});
    }
  }
  for(const [i,p] of [[-5.3,4.7],[5.3,4.7],[-5.5,-5.7],[5.5,-5.7],[0,6.1]].entries())stops.push({id:'atrium-'+i,x:p[0],z:p[1],look:{x:layout.garden.x,z:layout.garden.z},zone:'atrium',kind:'orient'});
  for(const w of layout.wings){
    const along=w.begin+(w.end-w.begin)*.65,p=w.id==='north'?{x:0,z:-along}:{x:(w.id==='east'?1:-1)*along,z:0};
    stops.push({id:'passage-'+w.id,...p,look:{x:w.x,z:w.z},zone:w.id,kind:'orient'});
  }
  const valid=stops.filter(p=>browsingWalkable(layout,p.x,p.z));stopsCache.set(layout,valid);return valid;
}
// Directory browsing belongs to the public aisles. A real store selection is
// the only reason for a visitor to cross a shop's threshold.
export function browsingWalkable(layout,x,z,r=.56,exitingShop=null){
  if(!walkable(layout,x,z,r))return false;
  return !nearbyShops(layout,x,z,r).some(s=>{if(s.id===exitingShop)return false;if(s.corner)return cornerContains(s,x,z);const p=toLocal(s,x,z);return Math.abs(p.x)<s.width/2+.1&&p.z<=0&&p.z> -s.depth-.2;});
}
// Collider positions remain on the aisle. Only the seated body settles back
// onto the bench, so other walkers still give its feet and seat approach room.
export function visualPosition(a){const sit=a.sit||0;return{x:a.x+((a.seat?.hip.x??a.x)-a.x)*sit,z:a.z+((a.seat?.hip.z??a.z)-a.z)*sit};}
export function visibleDevice(a,time){
  if(!a.leisure||a.leisure==='rest'||a.leisure==='newspaper')return null;
  const age=time-(a.leisureAt||0),opening=smooth(age/1.1),closing=a.phase==='rising'?1-smooth((time-a.transitionAt)/.7):a.phase==='packing'?1-smooth((time-a.transitionAt)/.8):1;
  const amount=opening*closing*(a.leisure==='laptop'?(a.sit||0):1);
  return amount>.005?{kind:a.leisure,amount}:null;
}
