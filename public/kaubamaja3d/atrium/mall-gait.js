// One distance clock drives both the planted feet and their audible contacts.
export const GAIT_RATE=4.2;
export const STEP_DISTANCE=Math.PI/GAIT_RATE;
const TAU=Math.PI*2;
export const gaitPhase=actor=>(actor.walked||0)*GAIT_RATE+(actor.seed||0);
export function footPose(phase,side,scale=1,moving=true){
  if(!moving)return{z:0,lift:0,roll:0,planted:true};
  const angle=((phase+(side===1?Math.PI:0))%TAU+TAU)%TAU;
  const stride=STEP_DISTANCE/scale;
  if(angle<=Math.PI)return{z:stride*(.5-angle/Math.PI),lift:0,roll:0,planted:true};
  const t=(angle-Math.PI)/Math.PI,smooth=t*t*(3-2*t);
  return{z:stride*(smooth-.5),lift:Math.sin(Math.PI*t)*.105,roll:Math.sin(TAU*t)*.12,planted:false};
}
export const gaitMotion=actor=>actor.transport&&!actor.moving?0:actor.gaitWeight??(actor.moving?1:0);
export function actorFootPose(actor,side){
  if(actor.gaitWeight===undefined||actor.transport)return footPose(gaitPhase(actor),side,actor.scale,actor.moving);
  const pose=footPose(gaitPhase(actor),side,actor.scale),amount=gaitMotion(actor);
  // Keep the planted foot in place as the last step settles. Scaling its
  // horizontal stride or resetting it to zero would make it slide on stopping.
  return{...pose,lift:pose.lift*amount,roll:pose.roll*amount,planted:pose.planted||amount===0};
}
export function footstepGain(screenFraction,interior,behindShopWall=false){
  const proximity=Math.max(0,Math.min(1,(screenFraction-.05)/.4));
  return .65*proximity**1.7*(interior?1:.55)*(behindShopWall?.2:1);
}
export class FootfallTracker{
  constructor(){this.previous=new Map();}
  update(actors){
    const ids=new Set(actors.map(a=>a.id)),contacts=[];
    for(const id of this.previous.keys())if(!ids.has(id))this.previous.delete(id);
    for(const actor of actors){
      const phase=gaitPhase(actor),old=this.previous.get(actor.id);this.previous.set(actor.id,phase);
      if(!actor.moving||old===undefined||phase<=old||phase-old>=Math.PI)continue;
      const index=Math.floor(phase/Math.PI);
      if(index===Math.floor(old/Math.PI)+1)contacts.push({actor,index,side:index%2===0?-1:1,phase,contactPhase:index*Math.PI});
    }
    return contacts;
  }
}
