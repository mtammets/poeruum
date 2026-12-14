// Conservative whole-body test, including arm swing and a margin beyond the
// image. Lifecycle changes must never be based only on the person's centre.
export function actorIntersectsFrame(project,actor,margin=.08){
  const radius=.9,base=actor.floorHeight??0,height=(actor.scale??1.5)*2.2,points=[];
  for(const x of[-radius,radius])for(const z of[-radius,radius])for(const y of[0,height])points.push(project(actor.x+x,base+y,actor.z+z));
  return ![p=>p.z< -1,p=>p.z>1,p=>p.x< -1-margin,p=>p.x>1+margin,p=>p.y< -1-margin,p=>p.y>1+margin].some(outside=>points.every(outside));
}
