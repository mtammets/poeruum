import {insideWalkShot as walk,productShot as product,productSide as side} from './mall-shots.js';
import {contextShots as context} from './mall-context-shots.js';
import {cornerCameraShop} from './mall-corner-layout.js';
import {nearInfoDesk,infoDeskShot} from './mall-info-shots.js';
export function insideWalkShot(shop,actor,variant=0,axis=1){
  const room=cornerCameraShop(shop,actor),shot=walk(room,actor,variant,axis);
  return room.cameraRoom?{...shot,id:shot.id+':room:'+room.cameraRoom}:shot;
}
export const productSide=(shop,frame)=>side(cornerCameraShop(shop,frame,true),frame);
export function productShot(shop,frame,...options){return product(cornerCameraShop(shop,frame,true),frame,...options);}
export function contextShots(layout,actor,compact=false){
  if(nearInfoDesk(layout,actor))return[infoDeskShot(layout,actor,0,compact)];
  const shop=layout.shops.find(s=>s.id===actor.inside);if(!shop?.corner)return context(layout,actor,compact);
  const room=cornerCameraShop(shop,actor);
  return context({...layout,shops:layout.shops.map(s=>s===shop?room:s)},actor,compact).map(shot=>({...shot,id:shot.id+':room:'+room.cameraRoom}));
}
