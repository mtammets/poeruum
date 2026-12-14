export const nearInfoDesk=(layout,actor)=>!!layout.info&&!!actor.infoVisit&&!actor.transport&&(actor.floorHeight??0)<1&&Math.hypot(actor.x-layout.info.x,actor.z-layout.info.z)<5.5;
export function infoDeskShot(layout,actor,coverage=0,compact=false){
  if(coverage===0)return{id:'info:wide',x:6,z:-11.4,height:1.55,offset:[-4.3,1.55,3.4],fov:compact?88:78,
    perspective:true,interior:true,role:'info',coverage:0,shotSize:'wide',axisSide:-1,establishing:true,minHold:7.5,motion:{zoom:1.025,seconds:12}};
  const place=layout.info.places.reduce((a,b)=>Math.hypot(actor.x-a.x,actor.z-a.z)<Math.hypot(actor.x-b.x,actor.z-b.z)?a:b);
  return{id:'info:conversation:'+place.id,x:place.x,z:place.z-.7,height:2.15,offset:[-3.4,.5,1.6],fov:compact?58:50,
    perspective:true,interior:true,role:'info',coverage:1,framing:'medium',shotSize:'medium',axisSide:-1,minHold:7,motion:{zoom:1.02,seconds:12}};
}
