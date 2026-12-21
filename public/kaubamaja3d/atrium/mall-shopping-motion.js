import {gaitMotion,gaitProfile,gaitSwing} from './mall-gait.js';

const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const ease=x=>{const t=clamp(x);return t*t*t*(t*(t*6-15)+10);};
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const unit=p=>{const length=Math.hypot(p.x,p.y,p.z)||1;return{x:p.x/length,y:p.y/length,z:p.z/length};};
const local=(a,p)=>{
  const c=Math.cos(a.angle),s=Math.sin(a.angle),scale=a.scale??1.455;
  return{x:((p.x-a.x)*c-(p.z-a.z)*s)/scale,
    y:(p.y-(a.floorHeight??.065))/scale+.1075,
    z:((p.x-a.x)*s+(p.z-a.z)*c)/scale};
};

// The elbow bends outside the torso; the hand remains inside a two-bone arm's
// reach. Pointing moves towards a real display, without touching or moving it.
function elbowFor(shoulder,hand,side){
  const delta={x:hand.x-shoulder.x,y:hand.y-shoulder.y,z:hand.z-shoulder.z};
  const length=Math.hypot(delta.x,delta.y,delta.z),direction=unit(delta);
  const pole={x:side*.8,y:-.45,z:.1},dot=pole.x*direction.x+pole.y*direction.y+pole.z*direction.z;
  const bend=unit({x:pole.x-dot*direction.x,y:pole.y-dot*direction.y,z:pole.z-dot*direction.z});
  const along=(.26**2-.255**2+length**2)/(2*Math.max(.01,length));
  const out=Math.sqrt(Math.max(0,.26**2-along**2));
  return{x:shoulder.x+direction.x*along+bend.x*out,
    y:shoulder.y+direction.y*along+bend.y*out,z:shoulder.z+direction.z*along+bend.z*out};
}

// Optional, purposeful shopping actions. Ordinary visitors, staff, café
// interactions and the native walking animation retain their existing poses.
export function shoppingPose(a,time){
  const action=a.shoppingAction;
  if(!action||a.staff||a.caretaker||a.builder||a.sit||a.transport||a.coffeeAction)return null;
  const age=time-action.startedAt,duration=action.duration;
  if(age<0||age>=duration)return null;
  const amount=ease(age/.55)*ease((duration-age)/.65)*(1-clamp(gaitMotion(a)));
  if(amount<.00001)return null;
  const target=local(a,action.target),side=action.side??(target.x<0?-1:1);
  const swing=gaitSwing(a),profile=gaitProfile(a),arms={};
  let pointDirection;
  for(const handSide of[-1,1]){
    const key=handSide===1?'right':'left',z=Math.sin(-swing*handSide)*-.34;
    const rest={x:handSide*.31,y:.78,z},restElbow={x:handSide*.31,y:1.035,z:z*.48+profile.elbow};
    const shoulder={x:handSide*.195,y:1.245,z:0};
    let destination={x:handSide*.30,y:.91,z:.11};
    if(handSide===side){
      if(action.kind==='consider')destination={x:side*.13,y:1.43,z:.33};
      else{
        pointDirection=unit({x:target.x-shoulder.x,y:target.y-shoulder.y,z:target.z-shoulder.z});
        destination={x:shoulder.x+pointDirection.x*.46,y:shoulder.y+pointDirection.y*.46,z:shoulder.z+pointDirection.z*.46};
      }
    }
    arms[key]=mix(rest,destination,amount);
    arms[key+'Elbow']=mix(restElbow,elbowFor(shoulder,destination,handSide),amount);
  }
  const glance=action.glance?local(a,action.glance):target;
  const attention=mix(target,glance,ease((age-duration*.45)/.65));
  return{...arms,amount,kind:action.kind,age,
    yaw:clamp(Math.atan2(attention.x,attention.z),-.7,.7)*amount,
    pitch:clamp(-Math.atan2(attention.y-1.6,Math.hypot(attention.x,attention.z)),-.2,.18)*amount,
    pointingSide:action.kind==='indicate'?side:null,pointDirection};
}
