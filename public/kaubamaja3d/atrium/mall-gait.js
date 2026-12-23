// Each person's distance clock drives both feet and their audible contacts.
export const GAIT_RATE=4.2;
export const STEP_DISTANCE=Math.PI/GAIT_RATE;
const TAU=Math.PI*2;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const standing=()=>({z:0,lift:0,roll:0,planted:true});
const profiles=new WeakMap();
const defaultProfile={stepDistance:STEP_DISTANCE,lift:.052,roll:.075};
export function gaitProfile(actor){
  const scale=actor.scale??1.455,cached=profiles.get(actor);
  if(cached&&cached.id===actor.id&&cached.seed===actor.seed&&cached.scale===scale)return cached.value;
  // Independent of the browsing RNG, crowd order and animation frame rate.
  // Reconstructing the same visitor must retain the same walk.
  let state=2166136261;
  for(const c of `gait:${actor.id??'person'}:${actor.seed??0}`)state=Math.imul(state^c.charCodeAt(0),16777619);
  const random=()=>{
    state=(state+0x6d2b79f5)>>>0;
    let n=Math.imul(state^(state>>>15),1|state);n^=n+Math.imul(n^(n>>>7),61|n);
    return((n^(n>>>14))>>>0)/4294967296;
  };
  const stepDistance=STEP_DISTANCE*(.82+random()*.36)*scale/1.455;
  // Local +Z faces forward: relaxed elbows bend behind the shoulder–hand line.
  const value=Object.freeze({stepDistance,rate:Math.PI/stepDistance,phase:random()*TAU,
    lift:.075+random()*.025,roll:.055+random()*.035,armSwing:.22+random()*.28,
    bob:.008+random()*.010,stance:.115+random()*.03,elbow:-(.015+random()*.035)});
  profiles.set(actor,{id:actor.id,seed:actor.seed,scale,value});
  return value;
}
export const gaitPhase=actor=>{const profile=gaitProfile(actor);return(actor.walked||0)*profile.rate+(actor.gaitPhaseOffset??profile.phase);};
export function footPose(phase,side,scale=1,moving=true,profile=defaultProfile){
  if(!moving)return standing();
  const angle=((phase+(side===1?Math.PI:0))%TAU+TAU)%TAU;
  const stride=profile.stepDistance/scale;
  if(angle<=Math.PI)return{z:stride*(.5-angle/Math.PI),lift:0,roll:0,planted:true};
  const t=(angle-Math.PI)/Math.PI,recovery=-t+6*t*t-4*t*t*t,arc=Math.sin(Math.PI*t);
  // Match the planted foot's velocity at lift-off and landing. A low, smooth
  // recovery arc avoids the shared high-kneed, marching silhouette.
  return{z:stride*(recovery-.5),lift:arc*arc*profile.lift,roll:Math.sin(TAU*t)*arc*profile.roll,planted:false};
}
export const gaitMotion=actor=>actor.transport&&!actor.moving?0:actor.gaitWeight??(actor.moving?1:0);
export const gaitSwing=actor=>Math.cos(gaitPhase(actor))*gaitProfile(actor).armSwing*gaitMotion(actor);
function settlingFoot(rest,side){
  const index=rest.order.indexOf(side),start=index===0?0:rest.durations[0],duration=rest.durations[index];
  const from=rest.feet[side],t=Math.max(0,Math.min(1,(rest.age-start)/duration));
  if(t===0)return from;
  if(t===1)return standing();
  const amount=smooth(t),arc=Math.sin(Math.PI*t);
  return{z:from.z*(1-amount),lift:from.lift*(1-amount)+arc*arc*.075,
    roll:from.roll*(1-amount),planted:false};
}
export function actorFootPose(actor,side){
  const profile=gaitProfile(actor);
  if(actor.transport&&!actor.moving||actor.gaitStanding)return standing();
  if(actor.gaitRest)return settlingFoot(actor.gaitRest,side);
  const moving=actor.moving||actor.gaitStanding===false;
  const pose=footPose(gaitPhase(actor),side,actor.scale,moving,profile);
  // The first recovery foot lifts from neutral while the supporting foot
  // stays anchored. Slow walking retains clearance instead of dragging toes.
  const amount=actor.gaitStartAge===undefined?1:smooth(actor.gaitStartAge/.22);
  return{...pose,lift:pose.lift*amount,roll:pose.roll*amount};
}
export function updateGaitFeet(actor,distance,dt){
  if(actor.transport&&!actor.moving){actor.gaitRest=null;actor.gaitStanding=true;actor.gaitIdle=0;return;}
  if(distance>1e-6){
    if(actor.gaitStanding!==false&&!actor.gaitRest){
      const profile=gaitProfile(actor),start=profile.phase<Math.PI?Math.PI/2:Math.PI*1.5;
      actor.gaitPhaseOffset=start-((actor.walked||0)-distance)*profile.rate;
      actor.gaitStartAge=0;
    }
    actor.gaitStanding=false;actor.gaitRest=null;actor.gaitIdle=0;
    actor.gaitStartAge=(actor.gaitStartAge??1)+dt;
    return;
  }
  if(actor.gaitStanding===undefined)actor.gaitStanding=!(actor.gaitWeight>0);
  if(actor.gaitStanding)return;
  actor.gaitIdle=(actor.gaitIdle||0)+dt;
  // Ignore a one-frame navigation waypoint. At a real stop, place the feet
  // one at a time: lift, move, plant, then bring the other foot alongside.
  if(!actor.gaitRest&&actor.gaitIdle>=.08){
    const feet={[-1]:actorFootPose(actor,-1),[1]:actorFootPose(actor,1)};
    const first=feet[-1].lift>feet[1].lift+.001?-1:feet[1].lift>feet[-1].lift+.001?1:feet[-1].z<feet[1].z?-1:1;
    const order=[first,-first],durations=order.map(side=>.26+Math.min(.13,Math.abs(feet[side].z)*.4));
    actor.gaitRest={age:0,feet,order,durations};
  }
  if(actor.gaitRest){
    actor.gaitRest.age+=dt;
    if(actor.gaitRest.age>=actor.gaitRest.durations[0]+actor.gaitRest.durations[1]){actor.gaitRest=null;actor.gaitStanding=true;}
  }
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
      const phase=gaitPhase(actor),old=this.previous.get(actor.id);this.previous.set(actor.id,{phase,offset:actor.gaitPhaseOffset});
      if(!actor.moving||old===undefined||old.offset!==actor.gaitPhaseOffset||phase<=old.phase||phase-old.phase>=Math.PI)continue;
      const index=Math.floor(phase/Math.PI);
      if(index===Math.floor(old.phase/Math.PI)+1)contacts.push({actor,index,side:index%2===0?-1:1,phase,contactPhase:index*Math.PI});
    }
    return contacts;
  }
}
