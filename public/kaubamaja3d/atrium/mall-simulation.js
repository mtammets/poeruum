import {MallLift} from './mall-lift-simulation.js';
import {UpperTours} from './mall-upper-simulation.js';
import {route,walkable,clearPath,toWorld,toLocal} from './mall-layout.js';
import {deviceType,loungeSeats,browsingWalkable,smooth,visualPosition} from './mall-leisure.js';
import {initBrowsing,browseRandom,chooseBrowsingStop,beginBrowsingPause,beginArrivalPause,foyerPoint,browsingRoute} from './mall-browsing.js';
import {walkingStep,settleWalking,updateGait,pedestrianBias,pedestrianSpeed} from './mall-walking.js';
import {workStation} from './mall-work.js';
import {CafeVisits} from './mall-cafe-simulation.js';
import {sameLevel} from './mall-cafe-layout.js';
import {cornerContains} from './mall-corner-layout.js';
import {InfoVisits} from './mall-info-simulation.js';
const hash=s=>{let n=0;for(const c of s)n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;return n;};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function overlapsPerson(x,z,radius,b){
  const reach=radius+b.radius+.045,dx=x-b.x,dz=z-b.z;
  if(dx*dx+dz*dz<reach*reach)return true;
  if(!b.sit||!b.seat)return false;
  const px=x-b.x-(b.seat.hip.x-b.x)*b.sit,pz=z-b.z-(b.seat.hip.z-b.z)*b.sit;
  return px*px+pz*pz<reach*reach;
}
export class MallSimulation{
  constructor(layout,onMoment=()=>{},{cafe=false,canAppear=()=>true,canRetire=()=>true}={}){this.canAppear=canAppear;this.canRetire=canRetire;this.cafeEnabled=cafe;this.cafe=new CafeVisits(this);this.upper=new UpperTours(this);this.info=new InfoVisits(this);this.layout=layout;this.onMoment=onMoment;this.actors=new Map();this.waiting=new Map();this.retired=new Map();this.ambientObstacles=[];this.time=0;this.nextArrival=0;this.nextDeparture=0;this.minDistance=Infinity;this.lift=new MallLift(this);}
  setLayout(layout){this.layout=layout;this.cafe.setLayout();this.upper.setLayout();for(const a of this.actors.values()){
    if(a.upperVisit||a.cafeVisit&&a.phase!=='to_cafe')continue;
    if(a.seat)a.seat=loungeSeats(layout).find(s=>s.id===a.seat.id)||null;
    if(['settling','seated','rising','using_device','packing'].includes(a.phase))continue;
    if(a.targetShop)a.targetShop=layout.shops.find(s=>s.id===a.targetShop.id)||null;
    if(a.infoVisit||a.phase==='in_store'||a.phase==='to_shop')this.sendToIntent(a);
    else if(a.goal)this.send(a,a.goal,a.phase==='route_wait'?a.resumePhase:a.phase);
  }}
  observe(snapshot){
    const now=Date.parse(snapshot.server_time),latest=new Map();
    const priority={page_view:0,visit:0,search:1,store_click:2,product_click:3,product_view:3};
    for(const e of [...snapshot.events].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)||(priority[a.action]??0)-(priority[b.action]??0))){
      const old=latest.get(e.session);
      latest.set(e.session,{id:e.session,device:deviceType(e.device_type)||old?.device,at:Date.parse(e.at),entered:old?.entered??Date.parse(e.at),until:Date.parse(e.at)+180000,
        storeId:e.store_id||null,product:e.product||null,action:e.action});
    }
    for(const v of snapshot.visitors||[]){
      if(v.active===false){
        latest.delete(v.id);this.waiting.delete(v.id);const a=this.actors.get(v.id);
        if(a){a.until=Math.min(a.until,now-1);a.departed=true;}
        else this.retired.set(v.id,{at:now,leftAt:now});
        continue;
      }
      const old=latest.get(v.id);
      const eventIsNewer=old&&old.at>Date.parse(v.activity_at);
      latest.set(v.id,{id:v.id,device:deviceType(v.device_type)||old?.device,at:Math.max(Date.parse(v.activity_at),old?.at||0),entered:Date.parse(v.entered_at),until:Date.parse(v.seen_at)+75000,
        presence:true,seenAt:Date.parse(v.seen_at),support:v.support_active===true,reading:v.reading_active===true&&!v.store_id&&!v.support_active,storeId:eventIsNewer?old.storeId:v.store_id||null,product:eventIsNewer?old.product:v.product_id||null,action:eventIsNewer?old.action:v.product_id?'product_view':v.store_id?'visit':'page_view'});
    }
    for(const shop of snapshot.stores){
      const id='builder:'+shop.id;
      if(shop.status==='construction'&&shop.building_active)latest.set(id,{id,at:now,entered:now,until:now+85000,storeId:shop.id,action:'building',builder:true});
      else{const a=this.actors.get(id);if(a)a.until=Math.min(a.until,now+5000);this.waiting.delete(id);}
    }
    for(const visitor of [...latest.values()].sort((a,b)=>a.entered-b.entered)){
      if(visitor.until<now)continue;
      const retired=this.retired.get(visitor.id);if(retired&&visitor.at<=retired.at&&(!visitor.presence||visitor.seenAt<=retired.leftAt))continue;
      const a=this.actors.get(visitor.id);
      if(a){
        if(a.hadPresence&&!visitor.presence&&visitor.at<=a.lastAt)continue;
        const changed=visitor.storeId!==a.intent.storeId||visitor.product!==a.intent.product||!!visitor.support!==!!a.intent.support||!!visitor.reading!==!!a.intent.reading;
        a.until=visitor.until;a.intent=visitor;a.action=visitor.action;a.hadPresence||=!!visitor.presence;a.departed=false;a.device||=visitor.device;
        if(changed&&!['entering','leaving'].includes(a.phase))this.sendToIntent(a);
        if(a.phase==='leaving'&&(visitor.at>a.lastAt||visitor.presence)){a.phase='welcome';a.waitUntil=this.time;a.path=[];a.screenExitComplete=false;a.screenExitAt=null;}
        a.lastAt=visitor.at;
      }else if(!this.waiting.get(visitor.id)?.presence||visitor.presence)this.waiting.set(visitor.id,visitor);
    }
  }
  send(a,goal,phase,preparedPath=null){
    if(phase==='leaving')a.infoVisit=null;
    if(this.cafe.redirect(a,goal,phase))return;
    if(a.sit>0||['settling','seated','rising','using_device','packing'].includes(a.phase)){
      a.afterRest={goal,phase,path:preparedPath||route(this.layout,a,goal)};a.path=[];
      if(!['rising','packing'].includes(a.phase)){a.transitionAt=this.time;a.sitFrom=a.sit||0;a.phase=a.sit>0?'rising':'packing';}
      return;
    }
    if(a.seat&&phase!=='to_seat')a.seat=null;
    a.leisure=null;a.browseAttention=null;a.goal=goal;a.path=preparedPath||route(this.layout,a,goal);a.phase=phase;a.blocked=0;a.progressAt=this.time;a.progressPosition={x:a.x,z:a.z};if(!a.path.length&&dist(a,goal)>.1){a.resumePhase=phase;a.phase='route_wait';a.waitUntil=this.time+1;}
  }
  wander(a){
    const choice=chooseBrowsingStop(this.layout,a,[...this.people,...this.ambientObstacles],this.time);
    if(!choice){
      a.path=[];
      // A full aisle may leave no browsing destination. Keep a seated guest
      // seated until a route is available, so the next attempt still stands up
      // before releasing the chair or reserving another one.
      if(!a.sit&&!['settling','seated','rising','using_device','packing'].includes(a.phase))a.phase='browsing';
      a.browseAttention=null;a.waitUntil=this.time+1.4+browseRandom(a)*3;return;
    }
    a.lookAt=choice.goal.look;this.send(a,choice.goal,'looking',choice.path);
  }
  finishBrowsing(a){
    a.browseStep++;initBrowsing(a,this.time);
    if(this.cafeEnabled&&this.time>a.nextCafeAt){
      a.nextCafeAt=this.time+120+browseRandom(a)*160;
      if(this.cafe.visit(a,{tour:browseRandom(a)<.35}))return;
      a.nextCafeAt=this.time+30+browseRandom(a)*40;
    }
    const seatDue=this.time>a.nextRestAt;
    if(seatDue){
      a.nextRestAt=this.time+65+browseRandom(a)*90;
      const seats=loungeSeats(this.layout).filter(s=>!this.people.some(b=>b!==a&&(b.seat?.id===s.id||dist(b,s)<1.4||b.goal&&dist(b.goal,s)<1.4))).sort((s,t)=>dist(a,s)-dist(a,t));
      let path;const seat=seats.find(s=>(path=route(this.layout,a,s)).length);
      if(seat){a.seat=seat;this.send(a,seat,'to_seat',path);return;}
    }
    if(['mobile','tablet'].includes(a.device)&&this.time>a.nextDeviceAt){
      a.browseAttention=null;a.phase='using_device';a.leisure=a.device==='mobile'?'phone':'tablet';a.leisureAt=this.time;a.waitUntil=this.time+5+browseRandom(a)*9;a.lastDevice=this.time;a.nextDeviceAt=this.time+50+browseRandom(a)*65;
      this.onMoment({type:'leisure',actor:a});return;
    }
    this.sendToIntent(a);
  }
  freeInside(shop,a){
    const options=[];
    if(a.builder)return {...toWorld(shop,workStation.x,workStation.z),angle:shop.angle+workStation.angle};
    const frame=shop.gallery.find(f=>f.product.id===a.intent.product||f.product.name===a.intent.product);
    a.focusProduct=frame||null;
    if(frame){
      // Queue beside the same picture when somebody is already looking at it.
      options.push({...frame.spot});
      for(const delta of[-1.28,1.28])options.push({...frame.spot,x:frame.spot.x+Math.cos(frame.rotation)*delta,z:frame.spot.z-Math.sin(frame.rotation)*delta});
    }else if(shop.corner){options.push(...shop.corner.browseSpots,...shop.gallery.map(f=>f.spot));}else{
      for(let z=-shop.depth+1.7;z<-1;z+=1.35)for(const dx of[-1.6,0,1.6])options.push({...toWorld(shop,dx,z),angle:shop.angle+Math.PI});
    }
    return options.find(p=>walkable(this.layout,p.x,p.z,a.radius)&&![...this.actors.values()].some(other=>other!==a&&sameLevel(a,other)&&(dist(p,other)<1.2||other.goal&&dist(p,other.goal)<1.2)))||null;
  }
  sendToIntent(a){
    if(a.intent.support&&this.info.visit(a))return;
    a.infoVisit=null;
    if(a.intent.reading&&!a.intent.storeId){a.readingRetryAt=this.time+3;if(this.cafe.read(a))return;}
    const shop=this.layout.shops.find(s=>s.id===a.intent.storeId);
    if(shop){a.targetShop=shop;const spot=this.freeInside(shop,a);if(spot)this.send(a,spot,'to_shop');else this.send(a,toWorld(shop,a.seed%2?1.8:-1.8,1.6+(a.seed%3)*.65),'waiting_shop');}
    else{
      if(a.cafeVisit?.reading&&!a.intent.reading){this.send(a,{x:-.68,z:7.7},'looking');return;}
      a.targetShop=null;a.focusProduct=null;this.wander(a);
    }
  }
  arrive(a,actors){
    if(!a.intent.storeId&&!a.intent.support&&!a.intent.reading&&!a.builder&&a.browseProfile.orientOnArrival){
      const goal=foyerPoint(this.layout,a,actors);
      if(goal){
        const path=browsingRoute(this.layout,a,goal,null,false);
        if(path.length){a.lookAt=goal.look;this.send(a,goal,'foyer',path);return;}
      }
    }
    this.sendToIntent(a);
  }
  advance(dt,wallNow){
    // Physics substeps prevent tunnelling even when a frame is delayed.
    const elapsed=Math.max(0,Math.min(dt,.2)),walked=new Map(this.people.map(a=>[a.id,a.walked||0]));
    let remaining=elapsed;
    while(remaining>0){const step=Math.min(remaining,.025);this.step(step,wallNow);remaining-=step;}
    if(elapsed>0)for(const a of this.actors.values())updateGait(a,(a.walked||0)-(walked.get(a.id)||0),elapsed);
  }
  step(dt,wallNow){
    this.time+=dt;
    for(const [id,v] of this.retired)if(v.leftAt<wallNow-180000)this.retired.delete(id);
    for(const [id,v] of this.waiting)if(v.until<wallNow)this.waiting.delete(id);
    if(this.waiting.size&&this.time>=this.nextArrival&&this.actors.size<240){
      const start={...this.layout.spawn};
      if(this.canAppear(start)&&![...this.actors.values()].some(a=>dist(a,start)<1.5)){
        const [id,v]=this.waiting.entries().next().value;this.waiting.delete(id);
        const seed=hash(id)%10000;
        const a={id,seed,browseStep:0,visitedStops:{},visitedZones:{},lastZone:null,lastRest:0,lastDevice:0,sit:0,seat:null,device:v.device||null,...start,angle:Math.PI,radius:.56,scale:1.42+(seed%3)*.035,moving:false,phase:'entering',path:[],
          intent:v,until:v.until,lastAt:v.at,hadPresence:!!v.presence,action:v.action,builder:!!v.builder,waitUntil:0,blocked:0,walked:0,walkVelocity:0,gaitWeight:0,inside:false};
        initBrowsing(a,this.time);this.actors.set(id,a);this.send(a,{x:-.68,z:7.7},'entering');this.nextArrival=this.time+1.2+browseRandom(a)*1.6;
      }
    }
    const actors=[...this.actors.values()];
    // Give people room to reach the exit instead of releasing an entire room
    // towards the same doorway on the same expired heartbeat.
    if(this.time>=this.nextDeparture){
      const departing=actors.filter(a=>wallNow>a.until&&!['entering','leaving'].includes(a.phase)&&a.afterRest?.phase!=='leaving'&&a.cafeVisit?.after?.phase!=='leaving'&&a.upperVisit?.after?.phase!=='leaving'&&!(a.phase==='route_wait'&&a.resumePhase==='leaving'))
        .sort((a,b)=>Math.hypot(a.x,a.z-this.layout.entrance.z)-Math.hypot(b.x,b.z-this.layout.entrance.z))[0];
      if(departing){this.send(departing,{...this.layout.exit},'leaving');this.nextDeparture=this.time+1.1+browseRandom(departing)*1.8;}
    }
    this.lift.prepare();this.lift.advance(dt);this.cafe.prepare();
    const collisionActors=[...actors,...this.ambientObstacles];
    for(const a of actors){
      a.moving=false;
      if(a.intent.reading&&!a.cafeVisit&&!a.upperVisit&&!a.departed&&!['entering','leaving'].includes(a.phase)&&this.time>=(a.readingRetryAt||0)){
        a.readingRetryAt=this.time+3;this.cafe.read(a);
      }
      if(!a.path.length||a.transport||a.sit>0)settleWalking(a,dt);
      if(this.lift.step(a,dt,collisionActors)||this.upper.step(a,dt,collisionActors)||this.cafe.step(a,dt,collisionActors))continue;
      if(this.info.step(a))continue;
      if(a.phase==='settling'){
        const sit=smooth((this.time-a.transitionAt)/1.2),next=visualPosition({...a,sit});
        if(collisionActors.some(b=>b!==a&&sameLevel(a,b)&&dist(next,visualPosition(b))<a.radius+b.radius+.045)){a.transitionAt+=dt;continue;}
        a.sit=sit;a.angle=a.seat.angle;
        if(a.sit>=1){a.phase='seated';a.leisure=a.device==='desktop'?'laptop':a.device==='mobile'?'phone':a.device==='tablet'?'tablet':'rest';a.leisureAt=this.time;a.waitUntil=this.time+10+browseRandom(a)*15;a.lastRest=this.time;a.lastDevice=this.time;a.nextRestAt=this.time+85+browseRandom(a)*95;a.nextDeviceAt=this.time+45+browseRandom(a)*65;this.onMoment({type:'leisure',actor:a});}continue;
      }
      if(a.phase==='rising'||a.phase==='packing'){
        const duration=a.phase==='rising'?1.5:1,sit=(a.sitFrom||0)*(1-smooth((this.time-a.transitionAt)/duration)),next=visualPosition({...a,sit});
        if(collisionActors.some(b=>b!==a&&sameLevel(a,b)&&dist(next,visualPosition(b))<a.radius+b.radius+.045)){a.transitionAt+=dt;continue;}
        a.sit=sit;
        if(this.time-a.transitionAt>=duration){const next=a.afterRest;a.sit=0;a.seat=null;a.leisure=null;a.afterRest=null;a.phase='browsing';if(next&&!['to_info','waiting_info'].includes(next.phase))this.send(a,next.goal,next.phase,next.path);else this.sendToIntent(a);}continue;
      }
      if(a.phase==='seated'||a.phase==='using_device'){
        if(this.time>a.waitUntil)this.sendToIntent(a);continue;
      }
      if(a.phase==='leaving'&&dist(a,this.layout.exit)<1.2){
        // The entire body must be off screen. An exit area prevents people
        // arriving side by side from blocking one shared endpoint forever.
        if(this.canRetire(a)){this.retired.set(a.id,{at:a.lastAt,leftAt:wallNow});this.actors.delete(a.id);continue;}
        if(dist(a,this.layout.exit)<.08)continue;
      }
      if(a.phase==='entering'&&a.z<8.4){
        this.arrive(a,collisionActors);
      }
      if(a.phase==='welcome'&&this.time>a.waitUntil)this.sendToIntent(a);
      if(a.phase==='route_wait'&&this.time>a.waitUntil)this.send(a,a.goal,a.resumePhase);
      if(a.phase==='browsing'&&this.time>a.waitUntil){
        if(a.intent.storeId)this.sendToIntent(a);
        else this.finishBrowsing(a);
      }
      a.moving=false;
      if(!a.path.length){
        if(a.phase==='entering'){this.arrive(a,collisionActors);}
        else if(a.phase==='foyer'){a.phase='welcome';beginArrivalPause(a,this.time);}
        else if(a.phase==='to_shop'){a.phase=a.builder?'working':'in_store';if(a.builder)a.workStarted=this.time;a.waitUntil=this.time+8;this.onMoment({type:a.builder?'building':'inspect',actor:a,shop:a.targetShop});}
        else if(a.phase==='looking'){a.phase='browsing';beginBrowsingPause(a,this.time);}
        else if(a.phase==='to_seat'){a.phase='settling';a.transitionAt=this.time;a.sit=0;}
        else if(a.phase==='waiting_shop'){if(this.time>a.waitUntil){const spot=this.freeInside(a.targetShop,a);if(spot)this.send(a,spot,'to_shop');a.waitUntil=this.time+2;}}
        else if(a.phase==='leaving'){this.send(a,{...this.layout.exit},'leaving');continue;}
        const target=a.phase==='working'?a.goal.angle:a.phase==='in_store'?(a.focusProduct?Math.atan2(a.focusProduct.x-a.x,a.focusProduct.z-a.z):a.goal?.angle??Math.PI):a.seat?a.seat.angle:a.lookAt?Math.atan2(a.lookAt.x-a.x,a.lookAt.z-a.z):a.angle;
        a.angle+=Math.atan2(Math.sin(target-a.angle),Math.cos(target-a.angle))*Math.min(1,dt*3);
        continue;
      }
      let others;const neighbours=()=>others||(others=[...actors.filter(b=>b!==a&&this.actors.has(b.id)&&sameLevel(a,b)).flatMap(b=>b.sit>0?[b,{...visualPosition(b),radius:b.radius}]:[b]),...this.ambientObstacles.filter(b=>sameLevel(a,b))]);
      if(a.path.length>1&&dist(a,a.goal)<2&&clearPath(this.layout,a,a.goal,a.radius,neighbours()))a.path=[a.goal];
      if(this.time-a.progressAt>1.3){
        if(dist(a,a.progressPosition)<.3){
          let detour=route(this.layout,a,a.goal,neighbours(),a.phase==='looking'&&!a.inside?browsingWalkable:walkable);
          if(a.phase==='looking')detour=browsingRoute(this.layout,a,a.goal,detour,false);
          if(detour.length)a.path=detour;
        }
        a.progressAt=this.time;a.progressPosition={x:a.x,z:a.z};
      }
      let next=a.path[0],distance=dist(a,next);
      // Reaching a waypoint's tolerance must not cut across a nearby jamb.
      if(distance<(a.path.length===1?.025:.07)&&(a.path.length===1||clearPath(this.layout,a,a.path[1],a.radius))){a.path.shift();if(!a.path.length)continue;next=a.path[0];distance=dist(a,next);}
      // One broad-phase check per walker, rather than testing the whole mall
      // for every attempted sidestep. Include the seated body's displaced hip.
      const nearby=actors.filter(b=>b!==a&&sameLevel(a,b)&&this.actors.has(b.id)&&
        (Math.abs(b.x-a.x)<4+a.radius+b.radius&&Math.abs(b.z-a.z)<4+a.radius+b.radius||b.sit>0&&b.seat&&Math.abs(b.seat.hip.x-a.x)<4+a.radius+b.radius&&Math.abs(b.seat.hip.z-a.z)<4+a.radius+b.radius));
      const heading=Math.atan2(next.x-a.x,next.z-a.z),bias=pedestrianBias(a,nearby,heading,dt)*Math.min(1,distance/1.5);
      const pace=pedestrianSpeed(a,[...nearby,...this.ambientObstacles],heading+bias),length=Math.min(distance,walkingStep(a,dt,undefined,pace));
      let moved=false;
      for(const offset of [bias,0,.38,-.38,.75,-.75,1.1,-1.1,1.5,-1.5]){
        const angle=heading+offset,nx=a.x+Math.sin(angle)*length,nz=a.z+Math.cos(angle)*length;
        if(!walkable(this.layout,nx,nz,a.radius))continue;
        if(a.phase==='looking'&&!browsingWalkable(this.layout,nx,nz,a.radius,a.inside||null))continue;
        if(nearby.some(b=>overlapsPerson(nx,nz,a.radius,b)))continue;
        if(this.ambientObstacles.some(b=>sameLevel(a,b)&&Math.hypot(nx-b.x,nz-b.z)<a.radius+b.radius+.045))continue;
        const before={x:a.x,z:a.z},oldZ=a.z;a.x=nx;a.z=nz;a.walked+=length;a.moving=true;moved=true;a.blocked=0;
        a.angle+=Math.atan2(Math.sin(angle-a.angle),Math.cos(angle-a.angle))*Math.min(1,dt*8);
        if(a.phase==='entering'&&oldZ>this.layout.entrance.z&&a.z<=this.layout.entrance.z)this.onMoment({type:'arrival',actor:a});
        const contained=(s,p)=>s.corner?cornerContains(s,p.x,p.z):toLocal(s,p.x,p.z).z<=0;
        if(a.inside){const shop=this.layout.shops.find(s=>s.id===a.inside);if(shop&&contained(shop,before)&&!contained(shop,a)){a.lastShop=a.inside;a.inside=false;this.onMoment({type:'exit_shop',actor:a,shop});}}
        if(a.phase==='to_shop'&&!a.inside&&a.targetShop&&!contained(a.targetShop,before)&&contained(a.targetShop,a)){a.inside=a.targetShop.id;this.onMoment({type:'enter_shop',actor:a,shop:a.targetShop});}
        break;
      }
      if(!moved){a.walkVelocity=0;a.blocked+=dt;if(a.phase==='foyer'&&a.blocked>2){this.sendToIntent(a);}
        else if(a.blocked>4&&a.targetShop&&a.phase==='to_shop')this.sendToIntent(a);
        else if(a.blocked>5&&!a.intent.storeId&&['looking','to_seat'].includes(a.phase)){a.seat=null;this.wander(a);}}
    }
  }
  get entryOpen(){return [...this.actors.values()].some(a=>(a.floorHeight??0)<1&&Math.abs(a.x)<2&&Math.abs(a.z-this.layout.entrance.z)<3);}
  get people(){return [...this.actors.values()];}
}
