import {liftActivityShots} from './mall-lift-shots.js';
import {toWorld} from './mall-layout.js';
import {walkingShots,entranceShot,welcomeShot} from './mall-shots.js';
import {escalatorShot,cafeWideShots} from './mall-cafe-shots.js';

// Every new person first receives a shot that connects them to a room or path.
// These also provide broad, reusable coverage while a closer view is prepared.
export function contextShots(layout,actor,compact=false){
  if(actor.liftTrip&&Math.hypot(actor.x-layout.lift.x,actor.z-layout.lift.z)<8)return liftActivityShots(layout.lift,compact);
  if(actor.transport)return[{...escalatorShot(compact),id:'activity:escalators',role:'escalator',coverage:0,establishing:true}];
  if((actor.floorHeight||0)>5)return cafeWideShots(compact);
  const shop=layout.shops.find(s=>s.id===actor.inside);
  if(shop){
    const z=Math.max(-shop.depth+2,Math.min(-2.6,-shop.depth*.52)),aim=toWorld(shop,0,z);
    return[1,-1].map(side=>{const eye=toWorld(shop,side*2.35,-.65);return{
      id:'context:shop:'+shop.id+':'+side,...aim,height:1.55,offset:[eye.x-aim.x,1.9,eye.z-aim.z],interior:true,
      fov:compact?96:86,role:'context',storeId:shop.id,establishing:true,shotSize:'wide',motion:{zoom:1.025,seconds:9}};});
  }
  if(actor.z>10.2&&Math.abs(actor.x)<3)return[1,-1].map(side=>({...entranceShot(compact,side),establishing:true}));
  if(actor.z>6.2&&Math.abs(actor.x)<3)return[1,-1].map(side=>({...welcomeShot(side),establishing:true}));
  return walkingShots(layout,actor,compact).map(s=>({...s,id:'context:'+s.id,role:'context',establishing:true,fov:s.fov+8,motion:{zoom:1.035,seconds:8}}));
}
