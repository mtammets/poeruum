import {createLedRest} from './mall-led-rest.js';
import {exteriorLedView} from './mall-led-view.js';
import {LivePopulation} from './live-population.js';
import {makeBuildingLayout,validBuilding} from './mall-building.js';
import {browsingWalkable} from './mall-leisure.js';
import {sceneSignature,refreshCatalogMetadata} from './mall-catalog.js';
import {upperWalkingShots} from './mall-upper-shots.js';
import {createMallRenderer} from './mall-renderer.js';
import {createWebQuality} from './mall-quality.js';
import {nextFrameDeadline} from './mall-frame-clock.js';
import {yieldToBrowser} from './mall-media.js';
import {buildInterior} from './mall-interior.js';
import {createPeopleAsync} from './mall-people.js';
import {makeLayout,toWorld,toLocal,prepareNavigationAsync,walkable} from './mall-layout.js';
import {MallSimulation} from './mall-simulation.js';
import {createCounterReadings} from './mall-counters.js';
import {ActivityDirector} from './mall-director.js';
import {StoryBeats,entranceShot,walkingShot,walkingShots,welcomeShot,outsideExitShot,doorShot,doorShots,exitShots,buildingShot,leisureShots} from './mall-shots.js';
import {insideWalkShot,productShot,productSide,contextShots} from './mall-space-shots.js';
import {ContinuityEditor,forecast,measureShot,assessShot,reversesDirection,coverageShots,cutGrammar,holdsAction} from './mall-editing.js';
import {workPose} from './mall-work.js';
import {MallCaretaker} from './mall-caretaker.js';
import {nearInfoDesk,infoDeskShot} from './mall-info-shots.js';
import {MallCleaningRobot} from './mall-cleaning-robot.js';
import {createCleaningRobot} from './mall-cleaning-robot-view.js';
import {liftShot,liftActivityShots} from './mall-lift-shots.js';
import {cafeShot,escalatorShot,cafeActivityShots,cafeLandingShot,cafeWideShots,escalatorRideShot} from './mall-cafe-shots.js';
import {SceneryDirector,sceneryShots,overviewShot} from './mall-scenery.js';
import {actorIntersectsFrame} from './mall-entrance-framing.js';
import {MallStaff} from './mall-staff.js';
import {MallInterludes} from './mall-interludes.js';
import {MallStoryDirector} from './mall-story-director.js';
import {storyAssessment} from './mall-story-shots.js';

const stage=createMallRenderer(document.getElementById('screen'),{quality:createWebQuality()});
await yieldToBrowser();
const people=await createPeopleAsync(stage.life),ledRest=createLedRest();
// Public website views do not connect to a provisioned Siirus/Pi device.
const audio={activate:async()=>{},toggle(){},moment(){},update(){},state:{enabled:false}};
const params=new URLSearchParams(location.search),testMode=false,preview=false;
// The public film combines architectural rides and short real-visitor scenes.
const cameraMode='story';
// The reviewed Pi building remains available even when the live API is offline.
let buildingPlan=await fetch('./building-plan.json').then(r=>{if(!r.ok)throw Error('Building unavailable');return r.json();});
if(!validBuilding(buildingPlan))throw Error('Invalid building plan');
let hostActive=true,renderCount=0,posterAspect=null;
const livePopulation=new LivePopulation();let liveActivity=null,lastLiveTick=-1;
const notify=(type,detail={})=>{if(window.parent!==window)window.parent.postMessage({type,...detail},location.origin);};
document.title='Poeruumi 3D-kaubamaja';
let layout=makeLayout([]),doors=null,counters=null,counts=null,signature='',latest=null,rebuilding=false,ready=false,connected=false,paused=false,manual=false,offset=0;
let time=0,fps=0,frames=0,fpsStart=performance.now(),last=performance.now(),nextFrame=last,lastCountCheck=0,lastDirectorAt=-1;
let externalTest=false,presented=false,warmFrames=0;const frameTimes=[];
const director=new ActivityDirector(),story=new StoryBeats(),editor=new ContinuityEditor(),scenery=new SceneryDirector();
const interludes=new MallInterludes();
const film=new MallStoryDirector();
let captureCuts=false,pendingCapture=null;const cutFrames=[];
const compact=()=>stage.aspect<1.5;
function hero(side=1){return overviewShot(layout,stage.aspect,side);}
function entry(){return entranceShot(compact());}
function promenade(side=1){return{id:'promenade:'+side,x:side*3,z:-2.5,width:compact()?20:28,offset:[side*17,13,23],height:2,hidePortal:true};}
function shopView(s,variant=0){return doorShot(s,variant,compact());}
function inside(s){
  const target=toWorld(s,s.status==='construction'?.4:0,s.status==='construction'?-2.3:-s.depth+1.7),eye=toWorld(s,1.35,-.65);
  return{id:'inside:'+s.id,...target,width:7,offset:[eye.x-target.x,1.65,eye.z-target.z],height:1.75,interior:true,fov:64,storeId:s.id};
}
function product(s,f,variant=0){return productShot(s,f,variant,compact(),undefined,stage.aspect);}
function wing(w){return{id:'wing:'+w.id,x:w.x,z:w.z,width:compact()?19:26,offset:w.id==='north'?[15,20,22]:[w.id==='east'?23:-23,20,16],height:1.9,hidePortal:true};}
function master(){
  return{...sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:frontage'),id:'master',role:'overview'};
}
function shopPreview(){
  const shops=layout.shops.filter(s=>s.status==='open'),shop=shops.find(s=>s.id===params.get('store'))||shops[0];
  if(!shop)return null;
  const target=toWorld(shop,0,.1),eye=toWorld(shop,1.5,10.5),focalLength=35;
  const fov=2*Math.atan(20.25*Math.max(1,1.3/stage.aspect)/(2*focalLength))*180/Math.PI;
  return{id:'preview:shop:'+shop.id,...target,height:2.7,offset:[eye.x-target.x,-.75,eye.z-target.z],perspective:true,fov,focalLength,storeId:shop.id,role:'scenery',motion:{zoom:1.02,seconds:24}};
}
function setShot(shot){stage.setShot(shot);}
function moment(e){audio.moment(e);if(cameraMode==='activity')director.moment(e,time);}
const onScreen=a=>actorIntersectsFrame((x,y,z)=>stage.project(x,y,z),a);
const simulation=new MallSimulation(layout,moment,{cafe:true,canAppear:a=>!onScreen(a),canRetire:a=>!onScreen(a)});
const caretaker=new MallCaretaker();
const houseStaff=new MallStaff({canRelocate:a=>!onScreen(a),lift:simulation.lift,cafe:simulation.cafe});
const cleaningRobot=new MallCleaningRobot(),robotView=createCleaningRobot(stage.life);
simulation.ambientObstacles=[cleaningRobot.actor];
async function apply(data){
  latest=data;
  const next=JSON.stringify(buildingPlan)+sceneSignature([...data.stores].sort((a,b)=>a.id.localeCompare(b.id)));
  if(next!==signature&&!rebuilding){
    rebuilding=true;
    try{
      const nextLayout=makeBuildingLayout(buildingPlan,data.stores),nextDoors=await buildInterior(stage,nextLayout,ledRest);
      await prepareNavigationAsync(nextLayout,walkable);
      await prepareNavigationAsync(nextLayout,browsingWalkable,[.56]);
      doors?.dispose();doors=nextDoors;layout=nextLayout;counters=createCounterReadings(layout);counters.refresh(counts);cleaningRobot.setLayout(layout);houseStaff.setLayout(layout);simulation.ambientObstacles=[cleaningRobot.actor,...houseStaff.actors,...(layout.info?[layout.info.attendant]:[])];simulation.setLayout(layout);caretaker.setLayout(layout);robotView.draw(cleaningRobot.actor);signature=next;
      if(!ready){
        doors.prepareProducts();
        // Show one complete opening view; the editor prepares subsequent views
        // in the background while this frame remains on screen.
        const openingView=hero();
        // Match object-fit: cover on the responsive poster, including tablet
        // and short phone viewports. Keep the same lens throughout the reveal.
        if(posterAspect){
          const source=overviewShot(layout,posterAspect);
          openingView.fov=2*Math.atan(Math.tan(source.fov*Math.PI/360)*Math.min(1,posterAspect/stage.aspect))*180/Math.PI;
        }
        stage.setShot(openingView);await stage.prime(openingView);
        people.prepare();people.draw([{x:0,z:4,angle:0,scale:1.45,seed:1,walked:0,moving:false,phase:'in_store'}],0);doors.update(simulation,0);await stage.prepare();people.draw([],0);
        const designView=preview&&params.get('view'),opening=designView==='exterior'?master():designView==='entry'?entry():designView==='shop'?shopPreview():designView?sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:'+designView):null;
        stage.setShot(opening||openingView);if(opening)manual=true;
        ready=true;last=performance.now();nextFrame=last;
      }else{doors.startProducts();director.reset();editor.reset({forgetCoverage:true});scenery.reset(stage,{forgetSequence:true});interludes.reset(stage,time);film.reset(stage,time,{forget:true});}
    }finally{rebuilding=false;}
  }
  refreshCatalogMetadata(layout,data.stores);
  doors?.refreshProducts();
  if(liveActivity)livePopulation.update(liveActivity,Date.now(),new Set(layout.shops.filter(s=>s.status==='open').map(s=>s.id)));
  if(externalTest)simulation.observe(data);
}
// The parent supplies only its public catalogue. No analytics, support messages,
// device capabilities or presence credentials are sent to a website visitor.
let pendingCatalog=null,draining=false;
async function drainCatalog(){
  if(draining)return;draining=true;
  try{while(pendingCatalog){const stores=pendingCatalog;pendingCatalog=null;await apply({state:'catalogue',server_time:new Date().toISOString(),stores,events:[],visitors:[]});}}
  catch{notify('mall:error');}finally{draining=false;}
}
window.addEventListener('message',event=>{
  if(event.source!==window.parent||event.origin!==location.origin)return;
  const data=event.data;
  if(data?.type==='mall:building'&&validBuilding(data.building)&&JSON.stringify(data.building)!==JSON.stringify(buildingPlan)){
    buildingPlan=data.building;pendingCatalog=pendingCatalog||latest?.stores||null;if(pendingCatalog)void drainCatalog();
  }
  if(data?.type==='mall:catalog'&&Array.isArray(data.stores)){
    if(validBuilding(data.building))buildingPlan=data.building;
    if(Number.isFinite(data.posterAspect)&&data.posterAspect>.1&&data.posterAspect<10)posterAspect=data.posterAspect;
    pendingCatalog=data.stores.filter(s=>s&&typeof s.id==='string'&&typeof s.name==='string'&&s.status==='open'&&Array.isArray(s.products)).slice(0,100);
    void drainCatalog();
  }
  if(data?.type==='mall:activity'){
    liveActivity=data.activity;livePopulation.update(liveActivity,Date.now(),new Set(layout.shops.filter(s=>s.status==='open').map(s=>s.id)));lastLiveTick=-1;
  }
  if(data?.type==='mall:playback'){
    // Activity refreshes repeat this state. Only a real playback transition
    // may reset the clock, otherwise faster presence polls interrupt motion.
    if(hostActive!==(data.active===true)||paused!==(data.paused===true)){
      stage.resetTiming();hostActive=data.active===true;paused=data.paused===true;
      last=performance.now();nextFrame=last;
    }
  }
  if(data?.type==='mall:reveal'&&ready){
    const latency=Number.isFinite(data.sentAt)?Math.max(0,Math.min(.25,(performance.timeOrigin+performance.now()-data.sentAt)/1000)):0;
    stage.seekOpening(Number.isFinite(data.age)?data.age+(data.paused?0:latency):0);
    stage.render(null,0);notify('mall:reveal-ready');
  }
});
stage.renderer.domElement.addEventListener('webglcontextlost',()=>notify('mall:context-lost'));
stage.renderer.domElement.addEventListener('mall:renderer-ready',()=>notify('mall:ready'));

// A bounded representation of the shared live counts, never synthetic traffic.
function liveTick(){
  if(externalTest||time-lastLiveTick<.8)return;lastLiveTick=time;
  const now=Date.now(),visitors=livePopulation.visitors(now);connected=livePopulation.live;
  simulation.observe({server_time:new Date(now).toISOString(),stores:layout.shops,events:[],visitors});
}
function walking(a){return walkingShot(layout,a,compact());}
function shopSides(shop){
  const shot=stage.shot,p=toLocal(shop,shot.x+shot.offset[0],shot.z+shot.offset[2]),side=p.x<0?-1:1;return[side,-side];
}
function actionShots(a){
  if(a.liftTrip&&Math.hypot(a.x-layout.lift.x,a.z-layout.lift.z)<8)return liftActivityShots(layout.lift,compact());
  if(nearInfoDesk(layout,a))return[infoDeskShot(layout,a,a.phase==='at_info'&&stage.shot.role==='info'&&(stage.shot.coverage===1||editor.age>=7.5)?1:0,compact())];
  if(a.upperVisit)return [...upperWalkingShots(layout,forecast(a,3.4),compact()),...upperWalkingShots(layout,a,compact())];
  if(a.cafeVisit&&(a.phase!=='to_cafe'||Math.hypot(a.x-6.1,a.z-5.1)<4))return cafeActivityShots(a,compact(),stage.shot.id==='activity:escalators:ride'?10:editor.age);
  if(['settling','seated','rising','using_device','packing'].includes(a.phase))return leisureShots(layout,a,compact());
  const occupied=layout.shops.find(s=>s.id===a.inside),variant=story.variant(a,time);
  if(occupied){
    const leaving=a.phase==='leaving'||a.intent.storeId!==occupied.id,local=toLocal(occupied,a.x,a.z),sides=shopSides(occupied);
    if(leaving){const ahead=forecast(a,1.8),nearDoor=occupied.corner?Math.hypot(ahead.x-occupied.x,ahead.z-occupied.z)<1.8:toLocal(occupied,ahead.x,ahead.z).z> -1.2;return [...sides.flatMap(side=>exitShots(occupied,compact(),side)),...sides.map(side=>insideWalkShot(occupied,a,0,side)),...(nearDoor?walkingShots(layout,forecast(a,4),compact()):contextShots(layout,a,compact()))];}
    if(a.phase==='working')return[buildingShot(occupied,variant,compact())];
    if(occupied.corner?Math.hypot(a.x-occupied.x,a.z-occupied.z)<1.8:local.z> -1.8)return sides.flatMap(side=>doorShots(occupied,compact(),side));
    const established=editor.subjectId===a.id&&editor.age>=3.8||stage.shot.role==='product'&&editor.subjectId===a.id;
    if(a.phase==='in_store'&&a.focusProduct&&established){
      const current=stage.shot,same=current.role==='product'&&current.id.includes(':'+a.focusProduct.product.id+':');
      const preferred=productSide(occupied,a.focusProduct),axes=same?[current.axisSide]:[preferred,-preferred];
      const shots=axes.map(side=>productShot(occupied,a.focusProduct,variant,compact(),side,stage.aspect));
      const record=story.record(a,time),frame=assessShot(stage,current,a,stage.diagnostics.framing);
      if(!record.productPresented&&editor.age>=3.8&&frame.safe){
        // The visible room shot already shows the visitor looking. Let that
        // hold establish attention, then reveal its object instead of asking
        // for another wide camera before the story can proceed.
        story.present(a,Math.max(editor.started,record.since),{role:'product',coverage:0});
        director.holdProduct(a,time);
      }
      if(record.productPresented&&variant===0&&current.role!=='product'&&frame.safe)return[current];
      return shots;
    }
    return sides.map(side=>insideWalkShot(occupied,a,variant,side));
  }
  if(a.phase==='entering')return[a.z>10.25?entry():welcomeShot()];
  if(a.phase==='leaving'&&a.z>7&&Math.abs(a.x)<2.8)return[1,-1].map(side=>a.z>11.1?outsideExitShot(compact(),side):welcomeShot(side));
  if(['foyer','welcome'].includes(a.phase)&&a.z>6.2&&Math.abs(a.x)<3.2)return[welcomeShot()];
  const approaching=a.targetShop&&Math.hypot(a.x-a.targetShop.x,a.z-a.targetShop.z)<8?a.targetShop:null;
  if(approaching)return [...shopSides(approaching).flatMap(side=>doorShots(approaching,compact(),side)),...walkingShots(layout,forecast(a,3.4),compact())];
  return [...walkingShots(layout,forecast(a,3.4),compact()),...walkingShots(layout,a,compact())];
}
function activityShots(a){
  if(a.upperVisit)return editor.subjectId!==a.id?upperWalkingShots(layout,a,compact(),{establishing:true}):actionShots(a);
  if(editor.subjectId!==a.id||stage.shot.establishing&&editor.history.at(-1)?.reason==='subject'&&editor.age<3.6)return contextShots(layout,a,compact());
  return actionShots(a);
}
function anticipate(a){
  if(nearInfoDesk(layout,a))return infoDeskShot(layout,a,a.phase==='at_info'&&stage.shot.role==='info'?1:0,compact());
  if(a.upperVisit)return upperWalkingShots(layout,forecast(a,4),compact()).find(s=>assessShot(stage,s,forecast(a,3.4)).safe);
  if(a.liftTrip)return liftActivityShots(layout.lift,compact())[0];
  if(a.transport){
    const ride=escalatorRideShot(compact());if(!stage.hasShot(ride))return ride;
    if(a.transport==='up'){if(!stage.hasShot(cafeLandingShot(compact())))return cafeLandingShot(compact());return [...cafeWideShots(compact())].reverse().find(s=>!stage.hasShot(s))||cafeWideShots(compact())[0];}
    return cafeActivityShots(a,compact())[0];
  }
  if(a.cafeVisit){
    if(a.phase==='cafe_walk'&&a.cafeVisit.mode==='exit')return cafeLandingShot(compact());
    if(a.phase==='cafe_walk'&&Math.hypot(a.x-a.cafeVisit.seat.x,a.z-a.cafeVisit.seat.z)<5)return cafeActivityShots({...a,phase:'cafe_settling'},compact())[0];
    return cafeActivityShots(a,compact())[0];
  }
  if(a.afterRest){
    // The destination is known while the device is being put away. Prepare
    // the walking view during that action, before the first step leaves it.
    const next={...a,phase:a.afterRest.phase,sit:0,seat:null,leisure:null,moving:true,path:a.afterRest.path},before=measureShot(stage.shot,next);
    return actionShots(forecast(next,1.3)).find(shot=>{const frame=measureShot(shot,forecast(next,2.4));return frame.fits&&!reversesDirection(before,frame,next);});
  }
  if(a.phase==='to_seat'&&a.seat)return leisureShots(layout,{...a,x:a.seat.x,z:a.seat.z,sit:1,angle:a.seat.angle},compact())[0];
  const occupied=layout.shops.find(s=>s.id===a.inside),current=stage.shot;
  if(occupied){
    const side=shopSides(occupied)[0];
    if(a.phase==='in_store'&&a.focusProduct&&(current.role==='product'||story.record(a,time).productPresented)){
      const nextCoverage=Math.min(2,(current.coverage||0)+1),next=productShot(occupied,a.focusProduct,nextCoverage,compact(),current.axisSide??side,stage.aspect);
      if(!stage.hasShot(next))return next;
      const room=contextShots(layout,a,compact()).find(s=>toLocal(occupied,s.x+s.offset[0],s.z+s.offset[2]).x*side>0);
      if(room&&!stage.hasShot(room))return room;
      // Prepare the release from this close-up before the visitor turns away.
      const leaving={...a,phase:'leaving',intent:{storeId:null},moving:true,path:[toWorld(occupied,0,0)]};
      const release=insideWalkShot(occupied,forecast(leaving,1.3),0,side);
      if(!stage.hasShot(release))return release;
      return exitShots(occupied,compact(),side).find(s=>!stage.hasShot(s));
    }
    if(a.phase==='working')return buildingShot(occupied,(story.workCoverage+1)%4,compact());
    if(a.phase==='leaving'||a.intent.storeId!==occupied.id){
      if(current.role==='door')return walkingShots(layout,forecast(a,4),compact()).find(s=>assessShot(stage,s,forecast(a,3.8)).safe);
      return exitShots(occupied,compact(),side).find(s=>assessShot(stage,s,forecast(a,3.8)).safe);
    }
    if(a.focusProduct&&Math.hypot(a.x-a.focusProduct.spot.x,a.z-a.focusProduct.spot.z)<3)return productShot(occupied,a.focusProduct,0,compact(),side,stage.aspect);
    return insideWalkShot(occupied,forecast(a,2.4),0,side);
  }
  if(a.phase==='entering')return welcomeShot();
  if(a.phase==='leaving'&&a.z>3){
    const side=current.x+current.offset[0]<0?-1:1,inside=welcomeShot(side);
    if(!stage.hasShot(inside))return inside;return outsideExitShot(compact(),side);
  }
  if(a.targetShop&&Math.hypot(a.x-a.targetShop.x,a.z-a.targetShop.z)<10){
    const side=shopSides(a.targetShop)[0];
    const ahead=forecast(a,2.4);
    if(current.role==='door'||toLocal(a.targetShop,ahead.x,ahead.z).z< -1.5)return insideWalkShot(a.targetShop,ahead,0,side);
    return doorShots(a.targetShop,compact(),side).find(s=>assessShot(stage,s,forecast(a,3.8)).safe);
  }
  return null;
}
function onEdit({phase,actor,shot,event}){
  if(phase==='before'){
    if(testMode&&captureCuts){stage.render(simulation.actors.get(editor.subjectId),0);pendingCapture={before:stage.renderer.domElement.toDataURL('image/jpeg',.72)};}
  }else{
    story.present(actor,time,shot);if(event.fromSubject!==actor.id)director.focus(actor,time);director.present(actor,time,shot);
    if(shot.role==='product'&&shot.coverage===0)director.holdProduct(actor,time);
    if(pendingCapture)pendingCapture.event=event;
  }
}
function directCamera(force=false){
  if(manual||!force&&time-lastDirectorAt<.2)return;lastDirectorAt=time;
  if(cameraMode==='story'){
    const tour=sceneryShots(layout,stage.aspect),overview=hero();
    if(!film.update(stage,{layout,actors:simulation.people,waiting:[...simulation.waiting.values()],time,
      wallTime:Date.now(),scenery,tour,overview,force}))scenery.update(stage,tour,overview,time,{force});
    return;
  }
  if(cameraMode==='tour'){
    scenery.update(stage,sceneryShots(layout,stage.aspect),hero(),time,{force});return;
  }
  const visible=simulation.actors.get(editor.subjectId);
  // An intentional entrance/exit at the image edge is a complete take. Let
  // the person cross the border instead of treating it as a framing failure.
  if(visible&&stage.shot.role==='entry-outside'){
    if(visible.phase==='entering'&&visible.z>12.2){stage.preload(welcomeShot());return;}
    if(visible.phase==='leaving'&&visible.z>14&&!visible.screenExitComplete){
      if(onScreen(visible)){visible.screenExitAt=null;return;}
      visible.screenExitAt??=time;if(time-visible.screenExitAt<.8)return;
      visible.screenExitComplete=true;
    }
  }
  const candidates=simulation.people.filter(a=>!a.screenExitComplete&&!(a.phase==='leaving'&&a.z>26&&!onScreen(a)));
  const protect=visible&&(visible.transport||['settling','rising','packing','cafe_settling','cafe_rising'].includes(visible.phase)||director.productHold?.id===visible.id&&time<director.productHold.until);
  if(interludes.update(stage,sceneryShots(layout,stage.aspect).filter(s=>s.space==='exterior'&&!s.rare),candidates,time,{
    subject:visible,queued:simulation.waiting.size>0,protectedAction:protect,
    canStart:!force&&editor.age>=6&&visible&&holdsAction(stage,stage.shot,visible,5),
    returnTo:()=>{
      const actor=director.choose(candidates,time);if(!actor)return null;
      const shots=activityShots(actor),future=forecast(actor,Math.max(3,stage.preparationSeconds||0));
      const shot=shots.find(s=>assessShot(stage,s,actor).safe&&assessShot(stage,s,future).safe)||shots.find(s=>assessShot(stage,s,actor).safe);
      return shot?{actor,shot}:null;
    },
    onStart:()=>{scenery.reset(stage);editor.reset();director.reset();},
    onEnd:target=>{editor.reset();director.reset();if(target)director.focus(target.actor,time);}
  }))return;
  let subject=director.choose(candidates,time);
  if(!subject){
    editor.reset();
    // A held interior angle can see the distant start of the approach. Show
    // the prepared entrance before admitting a queued visitor in that case.
    if(simulation.waiting.size){scenery.reset(stage);stage.preload(entry(),true);if(stage.shot.id!==entry().id)stage.commitShot(entry());return;}
    scenery.update(stage,sceneryShots(layout,stage.aspect),hero(),time,{force});return;
  }
  scenery.reset(stage);
  if(visible&&!visible.screenExitComplete&&visible!==subject&&!assessShot(stage,stage.shot,forecast(visible,3.4),stage.diagnostics.framing).safe&&!(editor.plan?.subjectId===subject.id&&stage.hasShot(editor.plan.shot))){
    // Finish covering the visible walk before preparing a different person's
    // scene. Otherwise that person can leave the frame during the next bake.
    subject=visible;director.focus(visible,time);
  }
  editor.update(stage,subject,activityShots(subject),time,{force,onCut:onEdit});
  if(!editor.plan)editor.anticipate(stage,subject,anticipate(subject));
  if(subject.inside||subject.transport||(subject.floorHeight||0)>5){
    const shop=layout.shops.find(s=>s.id===subject.inside),side=shop?shopSides(shop)[0]:0;
    const options=subject.upperVisit?upperWalkingShots(layout,subject,compact(),{establishing:true}):contextShots(layout,subject,compact());
    if(shop)options.sort((a,b)=>Number(toLocal(shop,b.x+b.offset[0],b.z+b.offset[2]).x*side>0)-Number(toLocal(shop,a.x+a.offset[0],a.z+a.offset[2]).x*side>0));
    const safety=options.find(shot=>assessShot(stage,shot,subject).safe&&assessShot(stage,shot,forecast(subject,3.4)).safe);
    if(safety)stage.preload(safety);
  }
}
function roomSound(){
  const shot=stage.shot;
  if(!shot.interior||shot.role==='info')return{room:shot.id.startsWith('entry:')?'entrance':'atrium',depth:0};
  const shop=layout.shops.find(s=>s.id===shot.storeId);
  const eye=shop?toLocal(shop,shot.x+shot.offset[0],shot.z+shot.offset[2]):null;
  return{room:'shop',depth:eye?Math.min(1,Math.max(0,-eye.z/9)):.5};
}
let lastAcoustics='';
function sendAcoustics(){
  const acoustics=roomSound();acoustics.depth=Math.round(acoustics.depth*100)/100;
  const key=acoustics.room+':'+acoustics.depth;
  if(key!==lastAcoustics){lastAcoustics=key;notify('mall:acoustics',{acoustics});}
}
function visiblePeople(){return simulation.people.filter(a=>{const p=stage.project(a.x,(a.floorHeight??0)+1.4,a.z);return p.z>=-1&&p.z<=1&&Math.abs(p.x)<1.55&&Math.abs(p.y)<1.7;});}
function advanceWorld(dt){
  simulation.advance(dt,Date.now()+offset);caretaker.advance(dt,simulation.people);
  houseStaff.advance(dt,simulation.people,[cleaningRobot.actor]);cleaningRobot.advance(dt,[...simulation.people,...houseStaff.actors]);
}
function frame(now){
  requestAnimationFrame(frame);ledRest.setPlayback(!document.hidden&&hostActive&&!paused);doors?.setPlayback(!document.hidden&&hostActive&&!paused);
  if(document.hidden||!hostActive){last=now;nextFrame=now;return;}
  // Photo arrivals also refresh a paused view; simulation time stays stopped.
  if(presented&&!rebuilding)doors?.updateProducts(now/1000);
  if(paused&&presented&&!stage.needsFrame&&!ledRest.needsFrame&&!doors?.needsFrame){last=now;nextFrame=now;return;}
  const deadline=nextFrameDeadline(now,nextFrame);if(deadline===null)return;nextFrame=deadline;
  const elapsed=now-last,dt=Math.min(.16,elapsed/1000);last=now;if(!ready||rebuilding)return;
  if(!presented){stage.prepareNext();if(!stage.render(null,0))return;if(++warmFrames>=3){presented=true;doors.startProducts();frameTimes.length=0;last=performance.now();nextFrame=last;fpsStart=last;frames=0;document.getElementById('curtain').classList.add('ready');notify('mall:ready');sendAcoustics();}return;}
  const frameStarted=performance.now();
  frameTimes.push(elapsed);if(frameTimes.length>300)frameTimes.shift();
  if(!paused){time+=dt;liveTick();advanceWorld(dt);}
  if(!paused)directCamera();else if(editor.plan||scenery.forced)directCamera(true);
  stage.prepareNext(elapsed,performance.now()-frameStarted);ledRest.update(paused?0:dt,{interior:!exteriorLedView(stage.shot)});doors?.update(simulation,paused?0:dt,time);if(now-lastCountCheck>1000){counters?.refresh();lastCountCheck=now;}
  const actors=visiblePeople(),staff=[caretaker.actor,layout.info?.attendant,...houseStaff.actors].filter(a=>{if(!a)return false;const p=stage.project(a.x,(a.floorHeight??0)+1.4,a.z);return p.z>=-1&&p.z<=1&&Math.abs(p.x)<1.55&&Math.abs(p.y)<1.7;});
  people.draw([...actors,...staff],time);
  robotView.draw(cleaningRobot.actor);
  const subjectId=cameraMode==='story'?film.subjectId:editor.subjectId;
  if(stage.render(manual?null:simulation.actors.get(subjectId),paused?0:dt))renderCount++;if(!paused)audio.update(actors,time,subjectId);
  sendAcoustics();
  if(pendingCapture?.event){pendingCapture.after=stage.renderer.domElement.toDataURL('image/jpeg',.72);cutFrames.push(pendingCapture);if(cutFrames.length>30)cutFrames.shift();pendingCapture=null;}
  frames++;if(now-fpsStart>2000){fps=Math.round(frames*1000/(now-fpsStart));fpsStart=now;frames=0;}
}
window.addEventListener('resize',()=>{
  scenery.reset(stage);interludes.reset(stage,time);
  film.resize(stage);
  const held=manual&&preview&&(stage.shot.id.startsWith('preview:shop:')?shopPreview():stage.shot.id==='master'?master():sceneryShots(layout,stage.aspect).find(s=>s.id===stage.shot.id));
  if(held)stage.setShot(held);else directCamera(true);
});
await document.fonts.load('600 40px Archivo');await document.fonts.ready;requestAnimationFrame(frame);notify('mall:request-catalog');
window.__atrium={get state(){const subjectId=cameraMode==='story'?film.subjectId:editor.subjectId,focus=simulation.actors.get(subjectId),assessment=focus?(cameraMode==='story'?storyAssessment(stage,stage.shot,focus,stage.diagnostics.cinema?.age||0):assessShot(stage,stage.shot,focus,stage.diagnostics.framing)):null,p=focus?stage.project(focus.x,(focus.floorHeight??0)+1.5,focus.z):null;return{connected,ready:ready&&presented,renderedFrames:renderCount,active:hostActive,mode:'live',representedVisitors:livePopulation.count,people:simulation.actors.size,queued:simulation.waiting.size,shops:layout.shops.length,openShops:layout.shops.filter(s=>s.status==='open').length,fps,shot:stage.shot.id,paused,manual,director:{...(cameraMode==='story'?film.state:director.state),subjectId,proposedSubjectId:cameraMode==='story'?film.subjectId:director.subjectId,cuts:cameraMode==='story'?film.sequence:editor.sequence,unobstructed:assessment?.clear??false,visibilityFraction:assessment?.visibleFraction??0,safe:assessment?.safe??false,fullBody:assessment?.fullBody??false,framed:assessment?.fits??false,shotSize:stage.shot.shotSize||'wide',visible:p?Math.abs(p.x)<.95&&Math.abs(p.y)<.95&&p.z>=-1&&p.z<=1:false},acoustics:roomSound(),audio:audio.state,...stage.diagnostics};},get editing(){return{...editor.state,history:editor.history};},get timing(){const t=[...frameTimes].sort((a,b)=>a-b);return{frames:t.length,median:t[Math.floor(t.length*.5)],p95:t[Math.floor(t.length*.95)],max:t.at(-1)};},get counters(){return counters?.values;},get actors(){return simulation.people.map(a=>({id:a.id,x:a.x,z:a.z,floorHeight:a.floorHeight??0,cafe:!!a.cafeVisit,upper:!!a.upperVisit,transport:a.transport,lift:a.liftTrip?.mode,phase:a.phase,departing:a.departed===true,moving:a.moving,builder:a.builder,work:workPose(a,time)?.task,workAge:a.workStarted===undefined?undefined:time-a.workStarted,radius:a.radius,product:a.focusProduct?.product.id,inside:a.inside,device:a.device,leisure:a.leisure,sit:a.sit,seat:a.seat?.id,browseStep:a.browseStep,stops:Object.keys(a.visitedStops||{})}));},get catalog(){return layout.shops.map(s=>({id:s.id,name:s.name,status:s.status,slot:s.slot,x:s.x,z:s.z,angle:s.angle,wing:s.wing,depth:s.depth,products:s.gallery.length,logo:!!s.logo}));}};
window.__mallV2=window.__atrium;
Object.defineProperty(window.__atrium,'caretaker',{get:()=>caretaker.state});
Object.defineProperty(window.__atrium,'cleaningRobot',{get:()=>cleaningRobot.state});
Object.defineProperty(window.__atrium,'lift',{get:()=>layout.lift?{...simulation.lift.state}:null});
Object.defineProperty(window.__atrium,'cafe',{get:()=>doors?.cafe});
Object.defineProperty(window.__atrium,'productImages',{get:()=>doors?.productImages});
Object.defineProperty(window.__atrium,'holiday',{get:()=>doors?.holiday});
Object.defineProperty(window.__atrium,'facade',{get:()=>doors?.facade});
Object.defineProperty(window.__atrium,'panorama',{get:()=>doors?.panorama});
Object.defineProperty(window.__atrium,'totems',{get:()=>doors?.totems});
Object.defineProperty(window.__atrium,'scenery',{get:()=>scenery.state});
Object.defineProperty(window.__atrium,'story',{get:()=>({...film.state,history:film.history})});
Object.defineProperty(window.__atrium,'staff',{get:()=>houseStaff.state});
Object.defineProperty(window.__atrium,'staffCoffee',{get:()=>houseStaff.coffee?.state});
Object.defineProperty(window.__atrium,'interludes',{get:()=>interludes.state});
if(testMode)window.__mallTest={cameraOptions(){const a=simulation.actors.get(editor.subjectId)||simulation.people[0];return a?coverageShots(activityShots(a)).map(shot=>({grammar:cutGrammar(stage.shot,shot,measureShot(stage.shot,a,stage.aspect,stage.diagnostics.framing),measureShot(shot,a,stage.aspect)),holds:holdsAction(stage,shot,a,5),id:shot.id,ready:stage.hasShot(shot),now:assessShot(stage,shot,a),future:assessShot(stage,shot,forecast(a,3.4))})):[];},cafe(id){const a=simulation.actors.get(id);return a?simulation.cafe.visit(a):false;},upper(id){const a=simulation.actors.get(id);return a?simulation.cafe.visit(a,{tour:true}):false;},work(variant=0){const a=simulation.people.find(a=>a.phase==='working');if(a){manual=true;stage.setShot(buildingShot(a.targetShop,variant,compact()));}},recordCuts(value=true){captureCuts=value;},get cutFrames(){return cutFrames;},async feed(data){externalTest=true;await apply({...data,state:'live'});},pause(value=true){paused=value;},advance(seconds){for(let i=0;i<seconds*30;i++){time+=1/30;liveTick();advanceWorld(1/30);}},shot(id){manual=true;const s=layout.shops.find(s=>s.id===id||'inside:'+s.id===id);stage.setShot(s?(id.startsWith('inside:')?inside(s):shopView(s)):id==='cafe'?cafeShot(compact()):id==='escalators'?escalatorShot(compact()):id==='entry'?entry():id==='entry:reverse'?entry(true):id==='atrium:-1'?hero(-1):id==='promenade'?promenade():id==='master'?master():layout.wings.some(w=>w.id===id)?wing(layout.wings.find(w=>w.id===id)):hero());},product(storeId,productId){manual=true;const s=layout.shops.find(s=>s.id===storeId),f=s?.gallery.find(f=>f.product.id===productId);if(f)stage.setShot(product(s,f));},get snapshot(){return latest;},get layout(){return layout;}};

Object.defineProperty(window.__atrium,'ceiling',{get:()=>doors?.ceiling});
Object.defineProperty(window.__atrium,'roofLed',{get:()=>doors?.roofLed});
window.__atrium.setRoofLed=enabled=>doors?.setRoofLed(enabled);
window.__atrium.setCeiling=mode=>doors?.setCeiling(mode);
window.__atrium.seekCeiling=seconds=>doors?.seekCeiling(seconds);

Object.defineProperty(window.__atrium,'liftLed',{get:()=>doors?.liftLed});

Object.defineProperty(window.__atrium,'ledRest',{get:()=>ledRest.state});
