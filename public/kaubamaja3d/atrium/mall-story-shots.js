import {cinematicShot,cinemaPose,cinematicTour} from './mall-cinema.js';
import {PerspectiveCamera,Vector3} from '../vendor/three.module.min.js';
import {actorIntersectsFrame} from './mall-entrance-framing.js';
import {forecast,assessShot,measureShot,angleChange,reversesDirection,scaleContrast,neutralInsertCut} from './mall-editing.js';
import {walkable} from './mall-layout.js';
import {upperWalkable} from './mall-upper-layout.js';
import {entranceShot,welcomeShot,walkingShots,leisureShots,doorShots,exitShots} from './mall-shots.js';
import {contextShots,insideWalkShot,productShot,productSide} from './mall-space-shots.js';
import {cafeActivityShots} from './mall-cafe-shots.js';
import {liftActivityShots} from './mall-lift-shots.js';
import {upperWalkingShots} from './mall-upper-shots.js';
import {nearInfoDesk,infoDeskShot} from './mall-info-shots.js';

const views=new WeakMap(),rides=new WeakMap(),tours=new WeakMap(),identity={zoom:1,x:0,y:0};
const radians=Math.PI/180;
function tourFor(layout,aspect){
  let cache=tours.get(layout);if(!cache){cache=new Map();tours.set(layout,cache);}
  const key=Math.round(aspect*1000);if(!cache.has(key))cache.set(key,cinematicTour(layout,aspect));return cache.get(key);
}
export function storyPlace(layout,actor,aspect){
  const tour=tourFor(layout,aspect),store=actor.inside||actor.intent?.storeId;
  return tour.find(s=>store?s.storeId===store&&!s.interior:s.id===(actor.cafeVisit?'scenery:cafe-atrium':'scenery:atrium'));
}
function portraitComposition(shot,actor,aspect){
  if(aspect>=1.25||shot.framing==='product'||actor.moving)return shot;
  const x=Math.round(actor.x*2)/2,z=Math.round(actor.z*2)/2;
  const height=(actor.floorHeight||0)+(shot.framing==='medium'?2.15:1.55);
  const eye=[shot.x+shot.offset[0],shot.height+shot.offset[1],shot.z+shot.offset[2]];
  const aim=[x,height,z],id=shot.id+':portrait:'+x+':'+z+':'+height;
  return{...shot,id,x,z,height,offset:eye.map((v,i)=>v-aim[i]),
    ...(shot.cinema?{cinema:{...shot.cinema,sourceId:undefined,aims:[aim,aim]}}:{})};
}

// A reserved single photograph makes a new arrival readable without waiting
// for two new travelling-camera anchors. The spawn remains outside this view;
// the visitor walks into frame instead of appearing in the middle of it.
export function arrivalViews(layout,aspect){
  let cache=views.get(layout);if(!cache){cache=new Map();views.set(layout,cache);}
  const key=Math.round(aspect*1000);if(cache.has(key))return cache.get(key);
  const compact=aspect<1.25,z=layout.spawn.z,aim=compact?z-8:z-12;
  const fov=compact?Math.min(94,78+Math.max(0,.9-aspect)*30)
    :2*Math.atan(Math.tan(54*radians/2)*Math.min(1,2.38/aspect))/radians;
  const wide={id:'entry:story:wide:'+key,x:layout.spawn.x,height:1.55,z:aim,
    offset:[8-layout.spawn.x,3.55,z-2-aim],perspective:true,space:'exterior',fov,
    role:'entry-outside',shotSize:'wide',duration:6.5,
    motion:{startZoom:1.006,zoom:1.035,seconds:14,ease:0}};
  const camera=new PerspectiveCamera(fov,aspect,.08,400);
  camera.position.set(wide.x+wide.offset[0],wide.height+wide.offset[1],wide.z+wide.offset[2]);
  for(let i=0;i<12;i++){
    camera.lookAt(wide.x,wide.height,wide.z);camera.updateMatrixWorld();
    if(!actorIntersectsFrame((x,y,z)=>new Vector3(x,y,z).project(camera),layout.spawn))break;
    wide.z-=.5;wide.offset[2]+=.5;
  }
  const approach={...cinematicShot({id:'arrival-approach:'+key,eye:[5,3.3,z-6],to:[4.2,3.3,z-8],
    aim:[-.68,2.1,z-12],endAim:[-.68,2.1,z-15],duration:5.2,travelDuration:8,
    kind:'track',fov:compact?65:40,fitted:true,space:'exterior'},aspect),role:'entry-outside',shotSize:'medium',framing:'medium'};
  const threshold=compact?{...cinematicShot({id:'arrival-threshold:'+key,eye:[3.5,3.7,20],to:[2.9,3.7,18.5],
    aim:[-.68,1.6,12],endAim:[-.68,1.6,9],duration:5.2,travelDuration:8,
    kind:'track',fov:65,fitted:true,space:'exterior'},aspect),role:'entry-outside',shotSize:'full'}
    :storyRide(layout,{...entranceShot(compact),space:'exterior'},aspect);
  const inside=storyRide(layout,welcomeShot(),aspect);
  const reverse=storyRide(layout,welcomeShot(-1),aspect);
  const result={wide,approach,threshold,inside,reverse};cache.set(key,result);return result;
}

// Reusable camera rigs belong to places, not to an actor's changing position.
// Their anchors can finish preparing while the actor walks toward the frame.
export function storyRide(layout,base,aspect){
  if(!base||base.cinema)return base;
  let cache=rides.get(layout);if(!cache){cache=new Map();rides.set(layout,cache);}
  const key=[base.id,base.fov,base.x,base.z,base.height,...base.offset,Math.round(aspect*1000)].join(':');
  if(cache.has(key))return cache.get(key);
  const eye=[base.x+base.offset[0],base.height+base.offset[1],base.z+base.offset[2]],aim=[base.x,base.height,base.z];
  const distance=Math.hypot(base.offset[0],base.offset[2])||1;
  const right=[base.offset[2]/distance,0,-base.offset[0]/distance];
  const forward=[-base.offset[0]/distance,0,-base.offset[2]/distance];
  const detail=base.framing==='product',duration=detail?4.8:base.framing==='medium'?5.2:6;
  const allowed=p=>base.space==='exterior'||(p[1]>5.8
    ?p[1]>9||upperWalkable(layout.upper,p[0],p[2],.18)
    :walkable(layout,p[0],p[2],.18));
  let endpoints=null;
  // Some original fixed stations sit exactly against the shop glazing. Move
  // the entire rig a little into the room before testing its lateral travel.
  for(const inset of base.interior?[0,.3,.6]:[0]){
    for(const distance of detail?[.12,.06]:[.6,.3,.12]){
      const from=eye.map((v,i)=>v+forward[i]*inset-right[i]*distance),to=eye.map((v,i)=>v+forward[i]*inset+right[i]*distance);
      if(Array.from({length:9},(_,i)=>from.map((v,k)=>v+(to[k]-v)*i/8)).every(allowed)){endpoints=[from,to];break;}
    }
    if(endpoints)break;
  }
  // A constrained doorway keeps its safe original station and a small crop
  // move. Never move a camera through a wall just to obtain parallax.
  if(!endpoints){const result={...base,duration,motion:{startZoom:1.006,zoom:1.025,seconds:duration+2,ease:0}};cache.set(key,result);return result;}
  const fov=detail?base.fov:Math.min(100,2*Math.atan(Math.tan(base.fov*radians/2)*Math.max(1,Math.min(1.2,.9/aspect)))/radians);
  const cinema=cinematicShot({id:'story:'+base.id+':'+Math.round(aspect*1000),eye:endpoints[0],to:endpoints[1],aim,
    fov,fitted:true,kind:detail?'detail-drift':'track',duration,travelDuration:duration+2,
    space:base.space,interior:base.interior,storeId:base.storeId},aspect);
  const result={...base,...cinema,role:base.role,framing:base.framing,productFrame:base.productFrame,
    productId:base.productId,coverage:base.coverage,axisSide:base.axisSide,shotSize:base.shotSize||'full',establishing:base.establishing};
  cache.set(key,result);if(cache.size>240)cache.delete(cache.keys().next().value);return result;
}

export function storyCandidates(layout,actor,aspect,beat='establish'){
  const compact=aspect<1.5,arrival=arrivalViews(layout,aspect);
  if(actor.phase==='entering'&&actor.z>10.2){
    if(actor.z>28)return[arrival.wide,arrival.approach];
    if(actor.z>21)return[arrival.approach,arrival.threshold,arrival.wide];
    return[arrival.threshold,arrival.inside,arrival.reverse,arrival.approach];
  }
  if(['entering','foyer','welcome'].includes(actor.phase)&&actor.z>6.2&&Math.abs(actor.x)<3.2)return[arrival.inside,arrival.reverse];
  let candidates=[];
  const shop=layout.shops.find(s=>s.id===actor.inside),approaching=actor.targetShop;
  if(actor.liftTrip)candidates=liftActivityShots(layout.lift,compact);
  else if(actor.upperVisit)candidates=upperWalkingShots(layout,actor,compact,{establishing:beat==='establish'});
  else if(actor.cafeVisit||actor.transport||actor.floorHeight>5)candidates=cafeActivityShots(actor,compact,beat==='establish'?0:10);
  else if(nearInfoDesk(layout,actor))candidates=[infoDeskShot(layout,actor,beat==='establish'?0:1,compact)];
  else if(shop&&actor.phase==='in_store'&&!actor.moving&&actor.focusProduct){
    const coverage=beat==='detail'?1:beat==='reaction'?2:0;
    const side=productSide(shop,actor.focusProduct);
    const room=tourFor(layout,aspect).find(s=>s.storeId===shop.id&&s.interior);
    candidates=[...(coverage===0&&room?[{...room,role:'context',shotSize:'wide',duration:6}]:[]),productShot(shop,actor.focusProduct,coverage,compact,side,aspect),
      ...(coverage===1?[]:contextShots(layout,actor,compact))];
  }else if(shop){
    candidates=[...([1,-1].map(side=>insideWalkShot(shop,actor,0,side))),
      ...(actor.phase==='leaving'?[...exitShots(shop,compact,1),...exitShots(shop,compact,-1)]:[]),...contextShots(layout,actor,compact)];
  }else if(['settling','seated','rising','using_device','packing'].includes(actor.phase))candidates=leisureShots(layout,actor,compact);
  else if(actor.phase==='leaving'&&actor.z>7&&Math.abs(actor.x)<3)candidates=[arrival.inside,arrival.threshold,arrival.approach,arrival.wide];
  else{
    if(approaching&&Math.hypot(actor.x-approaching.x,actor.z-approaching.z)<7)candidates.push(...doorShots(approaching,compact,1),...doorShots(approaching,compact,-1));
    candidates.push(...(beat==='establish'?contextShots(layout,actor,compact):walkingShots(layout,actor,compact)));
  }
  return candidates.filter(Boolean).map(s=>storyRide(layout,portraitComposition(s,actor,aspect),aspect));
}

export function storyView(shot,age=0){
  if(!shot.cinema)return shot;
  const {eye,aim,fov}=cinemaPose(shot,age);
  return{...shot,id:shot.id+':pose:'+Math.round(age*4),sourceId:undefined,x:aim[0],height:aim[1],z:aim[2],
    offset:eye.map((v,i)=>v-aim[i]),fov};
}

export function storyAssessment(stage,shot,actor,age=0){
  return assessShot(stage,storyView(shot,age),actor,identity);
}

// An object insert is motivated by the person's eyeline. Otherwise a cut on
// the same subject needs a real angle/scale change and must keep screen travel
// consistent. Judge the outgoing moving camera at the actual edit position.
export function storyCut(stage,current,next,actor,{age=0,delay=0}={}){
  const a=forecast(actor,delay),before=storyAssessment(stage,current,a,age+delay),after=storyAssessment(stage,next,a);
  const contrast=scaleContrast(before,after),angle=angleChange(before,after,a),shift=Math.abs(before.x-after.x);
  const insert=neutralInsertCut(current,next),related=before.safe&&after.safe&&before.bodySize>.18;
  const reversed=related&&!insert&&reversesDirection(before,after,a);
  const allowed=!related||!reversed&&(insert||(contrast>=1.4||angle>=30)&&shift<1.1);
  return{allowed,contrast,angle,shift,reversed,reason:insert?'look-object-reaction':!related?'establish':contrast>=1.4?'scale':'angle'};
}

// Framing and visibility are checked at the moving camera's actual pose, also
// at the eventual cut. An old photograph being ready never makes it suitable.
export function storyCoverage(stage,shot,actor,{delay=0,seconds=3,age=0}={}){
  const samples=[0,seconds/2,seconds].map(t=>({actor:forecast(actor,delay+t),view:storyView(shot,age+t)}));
  if(samples.some(s=>!measureShot(s.view,s.actor,stage.aspect,identity).fits))return false;
  return samples.every(s=>assessShot(stage,s.view,s.actor,identity).safe);
}
