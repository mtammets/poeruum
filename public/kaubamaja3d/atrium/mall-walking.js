export function walkingSpeed(a){
  if(a.cafeVisit&&(a.floorHeight??0)>5&&!a.upperVisit)return 1.25;
  if(a.upperVisit)return 1.45+(a.seed%4)*.06;
  if(a.builder)return 1.3;
  return Math.min(1.78,(a.walkSpeed??(1.45+(a.seed%4)*.06))*(a.phase==='looking'?(a.browsePace??1):1));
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
