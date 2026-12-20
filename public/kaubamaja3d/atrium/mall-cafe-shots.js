import {CAFE_FLOOR} from './mall-cafe-layout.js';

export function cafeAtriumShot(compact=false){
  return{id:'scenery:cafe-atrium',x:-12.5,z:-17.5,height:10,offset:[9.1,-2,6.1],
    perspective:true,fov:compact?78:64,role:'scenery',duration:26,motion:{zoom:1.025,seconds:24}};
}

export function cafeShot(compact = false) {
  return {id: 'scenery:cafe', x: -2.8, z: -11.2, height: CAFE_FLOOR + 1.45, offset: [9.4, 1.7, 8.7],
    perspective: true, fov: compact ? 72 : 60, role: 'scenery', duration: 24, motion: {zoom: 1.045, seconds: 22}};
}
export function cafeWideShots(compact=false){
  const front={...cafeShot(compact),id:'activity:cafe',role:'cafe',coverage:0,establishing:true};
  return[front,{...front,id:'activity:cafe:reverse',x:-1.5,z:-9.2,offset:[0,1.7,-5.8],fov:compact?84:72}];
}
export function escalatorShot(compact = false) {
  return {id: 'scenery:escalators', x: 7.1, z: -2, height: 4.1, offset: [-8.7, 4.6, 11],
    perspective: true, fov: compact ? 78 : 65, role: 'scenery', duration: 24, motion: {zoom: 1.025, seconds: 22}};
}
export function escalatorRideShot(compact=false){
  return{id:'activity:escalators:ride',x:7.1,z:-2,height:4.5,offset:[-5.8,1.65,4.5],perspective:true,
      fov:compact?86:76,role:'escalator',coverage:1,framing:'medium',shotSize:'medium',minHold:4.5,motion:{zoom:1.035,seconds:10}};
}
export function cafeLandingShot(compact=false){
  return{id:'activity:escalators:landing',x:7.1,z:-8.5,height:CAFE_FLOOR+1.5,offset:[-4.3,1.7,-3.6],perspective:true,
    fov:compact?86:78,role:'escalator',coverage:2,shotSize:'full',minHold:3.5,motion:{zoom:1.025,seconds:9}};
}
export function cafeActivityShots(actor, compact = false, age=0) {
  if(actor.transport||actor.phase==='to_cafe'){
    const wide={...escalatorShot(compact),id:'activity:escalators',role:'escalator',coverage:0,minHold:5.5,establishing:true};
    const middle=actor.z<1.6&&actor.z>-5.5;
    const close=escalatorRideShot(compact);
    if(actor.transport&&actor.z< -5.4)return[cafeLandingShot(compact),wide];
    return actor.transport&&middle&&age>=5.5?[close,wide]:[wide];
  }
  const seat=actor.cafeVisit?.seat,x=seat?.x??actor.x,target=seat?.hip||actor;
  const [wide,reverse]=cafeWideShots(compact),angle=seat?.angle||0;
  if(actor.cafeVisit?.reading&&['order','receive','clear_counter'].includes(actor.cafeVisit.mode)){
    return [{id:'activity:cafe:order',x:-11.3,z:-17.7,height:CAFE_FLOOR+1.55,offset:[3.9,1.7,4.4],
      perspective:true,fov:compact?78:62,role:'cafe',coverage:1,shotSize:'medium',minHold:5},wide,reverse];
  }
  const close={id:'cafe:table:'+(seat?.id||x),x:target.x,z:target.z,height:CAFE_FLOOR+1.35,
    offset:[Math.sin(angle)*4.6+Math.cos(angle)*3.2,1.7,Math.cos(angle)*4.6-Math.sin(angle)*3.2],perspective:true,fov:compact?76:66,role:'cafe',coverage:1,shotSize:'medium',minHold:5,
    motion:{zoom:1.04,seconds:12}};
  if(actor.phase==='cafe_walk'&&actor.x>4)return[cafeLandingShot(compact),wide,reverse];
  return actor.phase==='cafe_walk'?[wide,reverse,close]:[close,wide,reverse];
}
