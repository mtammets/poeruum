import {shopEntranceWidth,SHOP_JAMB_WIDTH} from './mall-shopfront.js';
import {shopGallery} from './mall-gallery-layout.js';
// The three named tenants share a fixed, connected corner redevelopment.
// Positions use scene units, as does the rest of the mall.
const identities={urgits:'9c3f64f4-d8aa-4262-bda8-b2f198b2e01f','kruk-kruk':'f3b1c1ac-af66-49c0-9f05-98f874eba71a',moreamoreceramics:'fea6f0e9-f7e8-430f-b6fd-3211d7ff8dc7'};
export const cornerRole=s=>Object.keys(identities).find(key=>s.id===identities[key]||s.slug===key);
export const inRectangle=(r,x,z,pad=0)=>x>=r.x0-pad&&x<=r.x1+pad&&z>=r.z0-pad&&z<=r.z1+pad;
export const cornerContains=(shop,x,z)=>shop.corner.rectangles.some(r=>inRectangle(r,x,z));
function crossesRectangle(a,b,r){
  let low=0,high=1;
  for(const [axis,min,max] of[['x',r.x0,r.x1],['z',r.z0,r.z1]]){
    const delta=b[axis]-a[axis];
    if(Math.abs(delta)<1e-10){if(a[axis]<=min||a[axis]>=max)return false;}
    else{const t0=(min-a[axis])/delta,t1=(max-a[axis])/delta;low=Math.max(low,Math.min(t0,t1));high=Math.min(high,Math.max(t0,t1));}
  }
  return low<high-1e-10;
}
export function blocksBoutiqueThreshold(layout,a,b,radius){
  // Sampled shortcuts can miss a tiny diagonal clip at a doorway. Test the
  // relocated boutiques' navigation jambs continuously, including approaches.
  return layout.shops.some(s=>!s.corner&&cornerRole(s)&&[-1,1].some(side=>{
    const near=side*(shopEntranceWidth(s)/2-radius),far=side*3.5;
    return crossesRectangle(a,b,{x0:s.x+Math.min(near,far),x1:s.x+Math.max(near,far),z0:s.z-.65,z1:s.z+.45});
  }));
}
const segmentDistance=(w,x,z)=>Math.hypot(w.axis==='x'?z-w.line:x-w.line,Math.max(w.start-(w.axis==='x'?x:z),0,(w.axis==='x'?x:z)-w.end));
export function cornerWalkable(shop,x,z,r=.56){
  return cornerContains(shop,x,z)&&!shop.corner.walls.some(w=>segmentDistance(w,x,z)<r+.12)&&!shop.corner.fixtures.some(f=>inRectangle(f,x,z,r));
}
export function configureCornerShop(shop){
  const role=cornerRole(shop);if(!role)return;
  if(role!=='moreamoreceramics'){
    Object.assign(shop,{x:role==='urgits'?16.25:23.45,z:-11.8,angle:0,wing:'atrium'});return;
  }
  const halfOpening=(shopEntranceWidth(shop)+SHOP_JAMB_WIDTH)/2;
  Object.assign(shop,{x:-8.5,z:-10,angle:0,depth:5.6,width:9.8,wing:'atrium',doorWidth:shopEntranceWidth(shop)});
  shop.corner={rectangles:[{x0:-18.2,x1:-2.7,z0:-15.6,z1:-10},{x0:-18.2,x1:-12.5,z0:-10,z1:-2.2}],
    walls:[{axis:'x',line:-15.6,start:-18.2,end:-2.7,normal:[0,1]},
      {axis:'z',line:-18.2,start:-15.6,end:-2.2,normal:[1,0]},
      {axis:'z',line:-2.7,start:-15.6,end:-10,normal:[-1,0],glass:true,fullHeight:true},
      {axis:'x',line:-10,start:-12.5,end:shop.x-halfOpening,normal:[0,1],glass:true},
      {axis:'x',line:-10,start:shop.x+halfOpening,end:-2.7,normal:[0,1],glass:true},
      {axis:'z',line:-12.5,start:-10,end:-2.2,normal:[1,0],glass:true},
      {axis:'x',line:-2.2,start:-18.2,end:-12.5,normal:[0,1],glass:true,fullHeight:true}],
    fixtures:[{x0:-12,x1:-9.6,z0:-11.75,z1:-10.65},{x0:-14.55,x1:-13.3,z0:-7.8,z1:-5.3},{x0:-4.2,x1:-2.9,z0:-11.9,z1:-10.8,counter:true}],
    browseSpots:[{x:-7.4,z:-13.1},{x:-11.5,z:-13.5},{x:-15.3,z:-13.4},{x:-16.25,z:-8.7},{x:-16.25,z:-4.3}].map(p=>({...p,angle:Math.PI}))};
}
export const cornerGallery=shopGallery;

export function cornerDevelopment(shops){
  if(!shops.some(cornerRole))return null;
  const small=shops.filter(s=>['urgits','kruk-kruk'].includes(cornerRole(s))),back=Math.min(-16.98,...small.map(s=>s.z-s.depth));
  return{foyer:{x0:12.5,x1:27.2,z0:-11.8,z1:2.05},
    upperAdditions:[{x0:12.5,x1:29.75,z0:back,z1:-11.8},{x0:26.75,x1:29.75,z0:back,z1:-5.2}],
    void:{x0:12.65,x1:26.75,z0:-11.8,z1:-5.2}};
}
// Existing shot lenses, movement and editing rules receive a local rectangular
// part of the L-shaped room. Only its origin changes with the occupied area.
export function cornerCameraShop(shop,point,frame=false){
  if(!shop.corner)return shop;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));let x,z,angle,room;
  if(frame&&point.rotation<-.1){x=-8.3;z=-12.8;angle=-Math.PI/2;room='east-wall';}
  else if(frame?point.rotation>.1:point.x<-12.5){x=-12.5;z=clamp(Math.round(point.z/2)*2,-12.3,-5.5);angle=Math.PI/2;room='west:'+z;}
  else{x=clamp(Math.round(point.x/2)*2,-14.9,-6);z=-10;angle=0;room='north:'+x;}
  return{...shop,x,z,angle,depth:angle===Math.PI/2?5.7:5.6,cameraRoom:room};
}
