import {visualPosition,smooth} from './mall-leisure.js';

export const CUP_GRIP=.192;
export const coffeeBlend=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const origin=a=>{
  const position=visualPosition(a),scale=a.scale,floor=a.floorHeight??.065;
  const drop=Math.max(0,floor-.1075*scale+.72*scale-(a.seat?.height??.52)-.12)*(a.sit||0);
  return{x:position.x,y:floor-.1075*scale-drop,z:position.z};
};
export function coffeeLocal(a,p){
  const o=origin(a),c=Math.cos(a.angle),s=Math.sin(a.angle),dx=p.x-o.x,dz=p.z-o.z;
  return{x:(dx*c-dz*s)/a.scale,y:(p.y-o.y)/a.scale,z:(dx*s+dz*c)/a.scale};
}
export function coffeeWorld(a,p){
  const o=origin(a),c=Math.cos(a.angle),s=Math.sin(a.angle);
  return{x:o.x+(p.x*c+p.z*s)*a.scale,y:o.y+p.y*a.scale,z:o.z+(-p.x*s+p.z*c)*a.scale};
}
export function coffeeGrip(a,cup){
  const yaw=(cup.worldAngle??a.angle)-a.angle;
  return{x:cup.x+Math.cos(yaw)*CUP_GRIP/a.scale,y:cup.y,z:cup.z-Math.sin(yaw)*CUP_GRIP/a.scale};
}
export const HANDOFF=Object.freeze({reach:.8,grasp:1.45,transfer:1.65,withdraw:1.85,end:3.15});
export function makeHandoff(giver,receiver,position,angle){
  return{age:0,giver:giver.id,receiver:receiver.id,start:{...position},startAngle:angle,
    angle:receiver.angle,contact:{x:(giver.x+receiver.x)/2,y:(giver.floorHeight??.065)+1.52,z:(giver.z+receiver.z)/2},
    finish:coffeeWorld(receiver,{x:.22,y:1.1,z:.19}),giverStartGrip:coffeeWorld(giver,coffeeGrip(giver,{...coffeeLocal(giver,position),worldAngle:angle}))};
}
export function handoffFrame(h){
  const t=h.age,turn=smooth(t/.45),angle=h.startAngle+Math.atan2(Math.sin(h.angle-h.startAngle),Math.cos(h.angle-h.startAngle))*turn;
  const position=t<HANDOFF.withdraw?coffeeBlend(h.start,h.contact,smooth((t-.45)/.75))
    :coffeeBlend(h.contact,h.finish,smooth((t-HANDOFF.withdraw)/.9));
  return{position,angle};
}
export function handoffPose(a){
  const action=a.coffeeAction,h=action?.handoff;if(!h)return null;
  const frame=handoffFrame(h),p=frame.position,dir={x:Math.cos(frame.angle),z:-Math.sin(frame.angle)},t=h.age;
  const rest={left:{x:-.30,y:.81,z:.06},right:{x:.30,y:.81,z:.08}};
  const cup={...coffeeLocal(a,p),physical:true,worldAngle:frame.angle,fill:1,tilt:0};
  if(a.id===h.receiver){
    const grip=coffeeGrip(a,cup),right=coffeeBlend(rest.right,grip,smooth((t-HANDOFF.reach)/(HANDOFF.grasp-HANDOFF.reach)));
    return{amount:1,pitch:0,left:rest.left,right,cup:a.coffeeHeld?cup:null};
  }
  // The supporting hand is under the cup before the offer travels forward.
  // The customer closes on the handle while the barista still supports it.
  const support=coffeeLocal(a,{x:p.x,y:p.y-.14,z:p.z});
  const bodyGrip=coffeeLocal(a,{x:p.x-dir.x*.12,y:p.y-.005,z:p.z-dir.z*.12});
  const startGrip=coffeeLocal(a,h.giverStartGrip);
  let left=coffeeBlend(rest.left,support,smooth(t/.30));
  let right=coffeeBlend(startGrip,bodyGrip,smooth((t-.20)/.25));
  if(t>1.8){
    const release=smooth((t-1.8)/.65),fixedLeft=coffeeLocal(a,{...h.contact,y:h.contact.y-.14});
    const fixedRight=coffeeLocal(a,{x:h.contact.x-Math.cos(h.angle)*.12,y:h.contact.y-.005,z:h.contact.z+Math.sin(h.angle)*.12});
    left=coffeeBlend(fixedLeft,rest.left,release);right=coffeeBlend(fixedRight,rest.right,release);
  }
  return{amount:1,pitch:0,left,right,cup:a.coffeeHeld?cup:null,supportingSaucer:true};
}
