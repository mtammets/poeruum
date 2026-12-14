import {CAFE_FLOOR} from './mall-cafe-layout.js';

// The new galleries use the established walking coverage: fixed cameras,
// the same focal lengths, action-line alternatives and minimum shot duration.
// Existing ground-floor, cafe and escalator camera definitions stay untouched.
export function upperWalkingShots(layout,actor,compact=false,{establishing=false}={}){
  const next=actor.path?.[0],distance=next?Math.hypot(next.x-actor.x,next.z-actor.z):0;
  const heading=distance?Math.atan2(next.x-actor.x,next.z-actor.z):actor.angle||0;
  const direction=Math.round(heading/(Math.PI/4)),angle=direction*Math.PI/4,lead=Math.min(1.3,distance);
  const x=Math.round((actor.x+Math.sin(heading)*lead)/2)*2,z=Math.round((actor.z+Math.cos(heading)*lead)/2)*2;
  const shots=[];
  for(const [i,turn] of[1.05,-1.05,1.75,-1.75,2.25,-2.25,.65,-.65].entries()){
    const theta=angle+turn,eye={x:x+Math.sin(theta)*9.8,z:z+Math.cos(theta)*9.8};
    if(actor.z< -15)eye.x=Math.max(-1.55,Math.min(1.55,eye.x));
    else if(Math.abs(actor.x)>16)eye.z=Math.max(-1.35,Math.min(1.35,eye.z));
    if(Math.hypot(eye.x-x,eye.z-z)<6)continue;
    // Keep eyes within the building envelope. Looking across the open atrium
    // is valid; the real geometry visibility check rejects intervening rails.
    if(!layout.upper.shell.rectangles.some(r=>eye.x>r.x0+.35&&eye.x<r.x1-.35&&eye.z>r.z0+.35&&eye.z<r.z1-.35))continue;
    shots.push({id:`upper:${x}:${z}:${direction}:${i}${establishing?':context':''}`,x,z,height:CAFE_FLOOR+1.55,offset:[eye.x-x,2,eye.z-z],
      width:16,perspective:true,fov:(compact?70:64)+(establishing?8:0),role:'cafe',coverage:establishing?0:1,establishing,
      shotSize:'full',motion:{zoom:1},minHold:5.5});
  }
  return shots;
}
