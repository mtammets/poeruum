import {productLabelSize} from './mall-product-labels.js';
import {FRAME_EDGE} from './mall-gallery-layout.js';
import {toWorld,toLocal,walkable} from './mall-layout.js';
import {visualPosition} from './mall-leisure.js';
import {workStation} from './mall-work.js';
import {makeCafeLayout,cafeViewClear} from './mall-cafe-layout.js';
const cafe=makeCafeLayout();
const walkingViews=new WeakMap();
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const motion=(_zoom=1,seconds=10)=>({zoom:1,seconds});
export class StoryBeats{
  constructor(){this.people=new Map();this.current=null;}
  keyFor(actor){return actor.id+':'+actor.phase+':'+(actor.inside||'')+':'+(actor.focusProduct?.product?.id||'');}
  record(actor,time){
    const key=this.keyFor(actor);let state=this.people.get(actor.id);
    if(!state||state.key!==key){state={key,since:time,workCoverage:0,productCoverage:0,productPresented:false};this.people.set(actor.id,state);}
    this.current=state;if(this.people.size>256)this.people.delete(this.people.keys().next().value);return state;
  }
  get workCoverage(){return this.current?.workCoverage||0;}
  variant(actor,time){
    const r=this.record(actor,time);
    if(actor.phase==='working')return time-r.since>=9?Math.min(2,r.workCoverage+1):r.workCoverage;
    if(actor.phase==='in_store'&&r.productPresented&&r.productCoverage<2&&time-r.since>=(r.productCoverage===0?5.8:4.6))return r.productCoverage+1;
    return actor.phase==='in_store'?r.productCoverage:0;
  }
  present(actor,time,shot){const r=this.record(actor,time);
    if(shot.role==='building'){r.since=time;r.workCoverage=shot.coverage;}
    else if(shot.role==='product'){r.since=time;r.productCoverage=shot.coverage;r.productPresented=true;}
  }
}
// Entrance coverage offers either side of the walking line. The editor keeps
// that side across the door so screen direction stays continuous.
export function entranceShot(compact=false,side=1){return{id:'entry:outside:'+side,x:0,z:13.1,height:1.55,offset:[side*7.8,3.8,10.2],width:17,perspective:true,fov:compact?70:64,role:'entry-outside',motion:motion(1.015)};}
export function welcomeShot(side=1){side=typeof side==='number'?side:1;return{id:'entry:welcome:'+side,x:0,z:8,height:1.55,offset:[side*6,2.1,-6.2],width:14,perspective:true,fov:45,role:'entry-inside',shotSize:'full',motion:motion(1.015)};}
export function outsideExitShot(compact=false,side=1){return entranceShot(compact,side);}
function hallPoint(layout,x,z){
  if(!layout.floors.some(f=>Math.abs(x-f.x)<f.w/2-.35&&Math.abs(z-f.z)<f.d/2-.35))return false;
  return !layout.shops.some(s=>{const p=toLocal(s,x,z);return Math.abs(p.x)<3.3&&p.z<.3&&p.z>-s.depth;});
}
function clearView(layout,eye,target){
  if(!cafeViewClear(layout.cafe,eye,{...target,y:1.55}))return false;
  for(let i=0;i<=16;i++){
    const t=i/16,x=eye.x+(target.x-eye.x)*t,z=eye.z+(target.z-eye.z)*t,y=eye.y+(1.55-eye.y)*t;
    if(y<5.5&&!hallPoint(layout,x,z))return false;
    const g=layout.garden;
    if(y<6&&Math.hypot(x-g.x,z-g.z)<1.5*(1-y/6)+.4)return false;
    for(const tx of[-8.5,8.5])if(y<4.2&&y>2&&Math.hypot(x-tx,z-7.6)<1.05)return false;
  }return true;
}
export function walkingShots(layout,actor,compact=false){
  const next=actor.path?.[0],distance=next?Math.hypot(next.x-actor.x,next.z-actor.z):0;
  const heading=distance?Math.atan2(next.x-actor.x,next.z-actor.z):actor.angle||0;
  const direction=Math.round(heading/(Math.PI/4)),angle=direction*Math.PI/4;
  const lead=Math.min(1.3,distance);let x=Math.round((actor.x+Math.sin(heading)*lead)/4)*4,z=Math.round((actor.z+Math.cos(heading)*lead)/4)*4;
  if(!walkable(layout,x,z,.1)){x=Math.round(actor.x*2)/2;z=Math.round(actor.z*2)/2;}
  const zone=actor.z<-15?'north':actor.x>16?'east':actor.x<-16?'west':'atrium',target={x,z},shots=[];
  // These camera positions and their obstruction tests depend only on the
  // static layout and the quantized walking station. Reuse them while the
  // visitor crosses that station; framing is still checked at each decision.
  let views=walkingViews.get(layout);if(!views){views=new Map();walkingViews.set(layout,views);}
  const key=[zone,x,z,direction,compact].join(':');if(views.has(key))return views.get(key);
  for(const [i,turn] of[1.05,-1.05,1.75,-1.75,2.25,-2.25].entries()){
    const theta=angle+turn,eye={x:x+Math.sin(theta)*9.8,z:z+Math.cos(theta)*9.8,y:3.55};
    if(zone==='atrium'){eye.x=clamp(eye.x,-10.8,10.8);eye.z=clamp(eye.z,-8.1,8.3);}
    else if(zone==='north')eye.x=clamp(eye.x,-1.55,1.55);else eye.z=clamp(eye.z,-1.35,1.35);
    if(!clearView(layout,eye,target))eye.y=4.7;
    if(Math.hypot(eye.x-x,eye.z-z)<6||!clearView(layout,eye,target))continue;
    shots.push({id:`follow:${zone}:${x}:${z}:${direction}:${i}`,x,z,height:1.55,offset:[eye.x-x,eye.y-1.55,eye.z-z],width:16,perspective:true,fov:compact?70:64,role:'walking',shotSize:'full',motion:{zoom:1},minHold:5.5});
  }
  // When a low angle is blocked, retain the same two possible sides of the
  // action line. The editor chooses the side continuous with the previous shot.
  for(const side of[1,-1]){
    const theta=angle+side*1.25,eye={x:x+Math.sin(theta)*12,z:z+Math.cos(theta)*12,y:10};
    if(!clearView(layout,eye,target))continue;
    shots.push({id:`follow:${zone}:${x}:${z}:${direction}:high:${side}`,x,z,height:1.55,offset:[eye.x-x,8.45,eye.z-z],width:18,perspective:true,fov:compact?64:56,role:'walking',shotSize:'full',motion:{zoom:1},minHold:5.5});
  }
  views.set(key,shots);if(views.size>256)views.delete(views.keys().next().value);
  return shots;
}
export function walkingShot(layout,actor,compact=false){return walkingShots(layout,actor,compact)[0];}
export function leisureShots(layout,actor,compact=false){
  const p=actor.seat?.hip||visualPosition(actor),angle=actor.seat?.angle??actor.angle,shots=[];
  const x=Math.round(p.x*2)/2,z=Math.round(p.z*2)/2;
  for(const [index,turn] of[.65,-.65,1.3,-1.3,1.8,-1.8,2.4,-2.4].entries()){
    const theta=angle+turn,eye={x:x+Math.sin(theta)*6.8,z:z+Math.cos(theta)*6.8,y:3.2};
    if(z<-15)eye.x=clamp(eye.x,-1.55,1.55);else if(Math.abs(x)>16)eye.z=clamp(eye.z,-1.35,1.35);
    else{eye.x=clamp(eye.x,-10.8,10.8);eye.z=clamp(eye.z,-8.1,8.3);}
    if(Math.hypot(eye.x-x,eye.z-z)<4.5)continue;
    if(!clearView(layout,eye,{x,z}))continue;
    const handheld=['phone','tablet'].includes(actor.leisure),qualityPenalty=Math.abs(Math.abs(turn)-(handheld?2.4:1.3))*.4;
    shots.push({id:`leisure:${actor.seat?.id||x+':'+z}:${Math.round(angle*4)}:${index}`,x,z,height:1.35,offset:[eye.x-x,eye.y-1.35,eye.z-z],perspective:true,fov:compact?65:58,role:'leisure',qualityPenalty,motion:motion(1.035)});
  }return shots.length?shots:walkingShots(layout,actor,compact);
}
export function doorShot(shop,variant=0,compact=false,side=1){
  const target=toWorld(shop,0,.4),positions=[[side*3.1,8.6],[side*1.6,4.2],[side*1.9,2.4],[side*.8,1.3]];
  const index=Math.max(0,positions.findIndex(([x,z])=>cafeViewClear(cafe,{...toWorld(shop,x,z),y:4.25},{...target,y:1.55}))),[x,z]=positions[index],d=toWorld({...shop,x:0,z:0},x,z);
  return{id:`shop:${shop.id}:${side}`,...target,height:1.55,offset:[d.x,2.7,d.z],width:12,perspective:true,fov:index?(compact?84:78):compact?62:56,storeId:shop.id,axisSide:side,role:'door',motion:motion(1.015)};
}
export function doorShots(shop,compact=false,side=1){
  const target=toWorld(shop,0,.4);
  return [[side*2.15,3.6,3.3,82],[side*1.65,2.25,3.15,90],[side*3.1,8.6,4.25,58]].map(([x,z,y,fov],i)=>{
    const eye=toWorld(shop,x,z);return{id:`shop:${shop.id}:${side}:station:${i}`,...target,height:1.55,
      offset:[eye.x-target.x,y-1.55,eye.z-target.z],perspective:true,fov:fov+(compact?6:0),storeId:shop.id,axisSide:side,
      role:'door',shotSize:'full',motion:{zoom:1},minHold:5.5};
  });
}
// Cover the walk toward the door from the back corner, then the threshold
// from outside. Both remain below the cafe floor and on the chosen axis.
export function exitShots(shop,compact=false,side=1){
  return[true,false].map(back=>{
    const target=toWorld(shop,back?-side:0,back?-shop.depth*.6:.4),eye=toWorld(shop,side*2.35,back?-shop.depth+.65:8.6);
    return{id:`shop:${shop.id}:${side}:exit:${back?'room':'door'}`,...target,height:1.55,offset:[eye.x-target.x,1.95,eye.z-target.z],
      perspective:true,fov:(back?90:80)+(compact?6:0),storeId:shop.id,axisSide:side,role:'door',shotSize:'wide',establishing:true,minHold:5.5,motion:{zoom:1}};
  });
}
export function insideWalkShot(shop,actor,variant=0,side=1){
  const local=toLocal(shop,actor.x,actor.z),working=actor.phase==='working',leaving=actor.phase==='leaving'||actor.intent&&actor.intent.storeId!==shop.id;
  const z=working?-2.3:clamp(Math.round((local.z+(leaving?1:-1))/3)*3,-shop.depth+1.6,-2.4);
  const target=toWorld(shop,working?.4:0,z),eye=toWorld(shop,side*(working?(variant?2.45:1.8):2.2),working?-.65:clamp(z+4.5,-shop.depth+.55,-.55));
  return{id:`inside:${shop.id}:${working?'work-'+variant:(leaving?'return:':'')+z}:${side}`,...target,height:1.55,offset:[eye.x-target.x,working?2:2.2,eye.z-target.z],width:8,interior:true,fov:working?68:72,storeId:shop.id,axisSide:side,role:working?'building':'inside',coverage:working?variant:undefined,motion:motion(working?1.06:1.015)};
}
export function buildingShot(shop,variant=0,compact=false){
  // Two angles read the hands. The storefront and reverse room view establish
  // the shop and its materials, with every wall still present.
  const besideEscalator=shop.wing==='atrium'&&shop.x>12&&shop.z<0,northEscalator=shop.wing==='atrium'&&shop.x>0&&shop.z===-10;
  const views=[
    {x:workStation.x,z:workStation.z,eyeX:2.55,eyeZ:-.65,eyeY:3.3,height:1.55,fov:72},
    {x:0,z:-.6,eyeX:northEscalator?-2.1:.4,eyeZ:northEscalator?4.8:besideEscalator?2.45:6.8,eyeY:3.7,height:2.3,fov:besideEscalator?78:62,outside:true},
    {x:workStation.x,z:workStation.z,eyeX:-2.5,eyeZ:-.65,eyeY:3.7,height:1.55,fov:82},
    {x:0,z:-2.5,eyeX:2.5,eyeZ:-shop.depth+.65,eyeY:4.55,height:1.45,fov:76}
  ],v=views[variant%4],target=toWorld(shop,v.x,v.z),eye=toWorld(shop,v.eyeX,v.eyeZ);
  return{id:`building:${shop.id}:${variant%4}`,...target,height:v.height,offset:[eye.x-target.x,v.eyeY-v.height,eye.z-target.z],interior:!v.outside,perspective:true,fov:v.fov+(compact?6:0),storeId:shop.id,role:'building',coverage:variant%4,motion:motion(variant%2?1.035:1.055,9)};
}
export function productSide(shop,frame){
  // Select usable space once for both views, not independently for each lens.
  const nx=Math.sin(frame.rotation),nz=Math.cos(frame.rotation);
  return [1,-1].map(side=>{const p=toLocal(shop,frame.x+nx*2.6+nz*2.8*side,frame.z+nz*2.6-nx*2.8*side);return{side,room:Math.min(2.55-Math.abs(p.x),p.z+shop.depth-.55,-.55-p.z)};}).sort((a,b)=>b.room-a.room)[0].side;
}
export function productShot(shop,frame,variant=0,compact=false,side=productSide(shop,frame),aspect=compact?.75:16/9){
  const nx=Math.sin(frame.rotation),nz=Math.cos(frame.rotation),detail=variant===1,medium=variant===2;
  const label=productLabelSize(frame.width),caption=label.gap+label.height;
  const display={y:frame.y-caption/2,width:frame.width+2*FRAME_EDGE,height:frame.height+2*FRAME_EDGE+caption};
  // The object insert separates the angles. Return on the side with room in
  // front of the visitor, so a corner never turns the reaction into a back view.
  if(medium)side=productSide(shop,frame);
  const normal=detail?1.3:medium?1.1:4.6,lateral=detail?.85:medium?2.4:2.5;
  const target={x:frame.x+nx*(detail?0:1.05),z:frame.z+nz*(detail?0:1.05)};
  const positionEye=n=>{const p=toLocal(shop,frame.x+nx*n+nz*lateral*side,frame.z+nz*n-nx*lateral*side);return toWorld(shop,clamp(p.x,-2.55,2.55),clamp(p.z,-shop.depth+.55,-.55));};
  const eye=positionEye(normal);
  const height=detail?display.y:medium?2.2:1.65,eyeY=detail?display.y:medium?2.65:3.15;
  let fov=medium?(compact?70:60):(compact?74:68);
  if(detail){
    // Fit the photograph and its caption, including the near oblique edge. The
    // eye is beside the visitor so the visitor cannot cover the product.
    const dx=target.x-eye.x,dz=target.z-eye.z,length=Math.hypot(dx,dz),fx=dx/length,fz=dz/length;
    let tangent=0;
    for(const edge of[-1,1]){
      const x=frame.x+nz*display.width/2*edge-eye.x,z=frame.z-nx*display.width/2*edge-eye.z,depth=x*fx+z*fz;
      tangent=Math.max(tangent,display.height/2/depth,Math.abs(x*fz-z*fx)/aspect/depth);
    }
    fov=2*Math.atan(tangent/.78)*180/Math.PI;
  }
  return{id:`product:${shop.id}:${frame.product.id}:${side}:${Math.round(aspect*1000)}:${variant}`,...target,height,offset:[eye.x-target.x,eyeY-height,eye.z-target.z],width:7,interior:true,fov,aspect,storeId:shop.id,productId:frame.product.id,axisSide:side,role:'product',coverage:variant,
    framing:detail?'product':medium?'medium':'full',shotSize:detail?'detail':medium?'medium':'wide',minHold:detail?4.6:5.8,
    productFrame:{x:frame.x,z:frame.z,rotation:frame.rotation,...display},
    motion:motion(detail?1.025:medium?1.035:1.05,detail?5:9),composition:detail?'object':medium?'profile':'person-and-object'};
}
