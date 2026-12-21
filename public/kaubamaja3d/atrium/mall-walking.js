import {updateGaitFeet} from './mall-gait.js';

export function walkingSpeed(a){
  const pace=a.walkSpeed??a.speed??(1.45+((a.seed??0)%4)*.06);
  // Keep the person's own pace upstairs too; cafe aisles invite a gentler walk.
  if(a.cafeVisit&&(a.floorHeight??0)>5&&!a.upperVisit)return Math.min(1.8,pace*.85);
  return Math.min(2.2,pace*(a.builder?.9:1)*(a.phase==='looking'?(a.browsePace??1):1));
}

const acceleration=2.4,deceleration=3;
export function walkingDistance(a){
  let length=0,from=a;
  for(const p of a.path||[]){length+=Math.hypot(p.x-from.x,p.z-from.z);from=p;}
  return length;
}
// Brake for the destination, not for each navigation waypoint. The entrance
// approach hands over to another route while the visitor is still walking.
export function walkingStep(a,dt,distance=a.phase==='entering'?Infinity:walkingDistance(a),speedLimit=Infinity){
  const before=a.walkVelocity??0,halfStep=deceleration*dt/2;
  // Include the distance travelled during this step, so braking is not always
  // one simulation step late and the final footfall can settle at low speed.
  const stoppingSpeed=Math.max(0,Math.sqrt(Math.max(0,halfStep**2+2*deceleration*Math.max(0,distance-.02)-deceleration*dt*before))-halfStep);
  const target=Math.min(walkingSpeed(a),speedLimit,stoppingSpeed);
  a.walkVelocity=Math.max(0,before+Math.max(-deceleration*dt,Math.min(acceleration*dt,target-before)));
  return Math.min(distance,(before+a.walkVelocity)*dt/2);
}
export function settleWalking(a,dt){
  if(a.walkVelocity!==undefined)a.walkVelocity=Math.max(0,a.walkVelocity-deceleration*dt);
}
export function updateGait(a,distance,dt){
  updateGaitFeet(a,distance,dt);
  const target=a.transport&&!a.moving?0:Math.min(1,distance/Math.max(dt,.001)/Math.max(.1,walkingSpeed(a)*.55));
  a.gaitWeight=(a.gaitWeight??0)+(target-(a.gaitWeight??0))*(1-Math.exp(-dt*12));
  if(a.gaitWeight<.001)a.gaitWeight=0;
}

// Ease off before reaching another person's body, then accelerate once the
// way clears. A very slow probe still permits the collision solver to sidestep.
export function pedestrianSpeed(a,actors,heading){
  let speed=Infinity;const dx=Math.sin(heading),dz=Math.cos(heading);
  for(const b of actors){
    if(b===a||Math.abs((b.floorHeight??0)-(a.floorHeight??0))>1)continue;
    const x=b.x-a.x,z=b.z-a.z,forward=x*dx+z*dz,lateral=x*dz-z*dx,reach=a.radius+b.radius+.12;
    if(forward<=0||forward>4||Math.abs(lateral)>=reach)continue;
    const gap=Math.max(0,forward-Math.sqrt(reach*reach-lateral*lateral));
    const ahead=b.moving?Math.cos((b.angle||0)-heading)*(b.walkVelocity??walkingSpeed(b)):0;
    speed=Math.min(speed,Math.max(.12,ahead+Math.sqrt(2*deceleration*gap)));
  }
  return speed;
}

// Anticipate a nearby pedestrian before body colliders touch. A small, held
// passing preference avoids repeatedly switching left/right behind someone.
// Doorways, escalator queues and shop interiors retain their constrained paths.
export function pedestrianBias(a,actors,heading,dt){
  let turn=0;
  if(a.goal&&!a.inside&&!a.cafeVisit&&!a.infoVisit&&a.z<8&&Math.hypot(a.x-a.goal.x,a.z-a.goal.z)>1.8){
    const dx=Math.sin(heading),dz=Math.cos(heading);let nearest=3;
    for(const b of actors){
      if(b===a||Math.abs((b.floorHeight??0)-(a.floorHeight??0))>1)continue;
      const x=b.x-a.x,z=b.z-a.z,forward=x*dx+z*dz,lateral=x*dz-z*dx;
      if(forward<=.05||forward>=nearest||Math.abs(lateral)>1.45)continue;
      const parallel=Math.sin(b.angle||0)*dx+Math.cos(b.angle||0)*dz;
      if(b.moving&&parallel>.8&&walkingSpeed(b)>walkingSpeed(a)+.08)continue;
      nearest=forward;
      if(a.passingId!==b.id){a.passingId=b.id;a.passingSide=Math.abs(lateral)>.25?(lateral>0?-1:1):1;}
      turn=a.passingSide*.72*Math.sqrt(Math.max(0,1-forward/3))*(1-Math.abs(lateral)/1.65);
    }
    if(!turn)a.passingId=null;
  }
  a.avoidTurn=(a.avoidTurn||0)+(turn-(a.avoidTurn||0))*Math.min(1,dt*4);
  return a.avoidTurn;
}
