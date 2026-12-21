import {route,walkable} from './mall-layout.js';
import {upperRoute,upperWalkable} from './mall-upper-layout.js';
import {CAFE_FLOOR,ESCALATOR_SPEED,escalatorSurface,sameLevel,coffeeStation} from './mall-cafe-layout.js';
import {visualPosition,smooth} from './mall-leisure.js';
import {COFFEE_BREW,coffeeBrew} from './mall-coffee-brew.js';
import {coffeeGrip,handoffPose} from './mall-coffee-motion.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),ground=.065;
const receptionCarry={x:.38,y:1.10,z:.48},baristaCarry={x:.22,y:1.10,z:.19};
const blend=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
export function coffeeLayout(info,cafe){
 const r=info.counter,gateZ=(r.back+r.returnEnd)/2,station=coffeeStation(cafe);
 return{home:{x:6.85,z:-13.13},inside:{x:7.65,z:gateZ},outside:{x:r.x1+.72,z:gateZ},
  frontStand:{x:7.3,z:-12.45},collection:{x:7.3,z:-10.15},pickup:{x:-12.65,z:-17.05},service:station.service,
  deskCup:{x:7.40,y:1.48,z:-12.43},frontCup:{x:7.3,y:r.top+.13,z:-11.24},cafeCup:station.cup,brewControl:station.control};
}
function local(a,p){const dx=p.x-a.x,dz=p.z-a.z,c=Math.cos(a.angle),s=Math.sin(a.angle);return{x:(dx*c-dz*s)/a.scale,y:(p.y-(a.floorHeight??ground)+.1075*a.scale)/a.scale,z:(dx*s+dz*c)/a.scale};}
export function heldCoffeePosition(a){
 const p=coffeePose(a)?.cup;if(!p)return null;const c=Math.cos(a.angle),s=Math.sin(a.angle);
 return{x:a.x+(p.x*c+p.z*s)*a.scale,y:(a.floorHeight??ground)-.1075*a.scale+p.y*a.scale,z:a.z+(-p.x*s+p.z*c)*a.scale};
}
export function coffeePose(a){
 const action=a.coffeeAction;if(!action)return null;
 const handoff=handoffPose(a);if(handoff)return handoff;
 const carry=a.staff==='barista'||a.cafeVisit?.reading?baristaCarry:receptionCarry;
 const age=action.age??0,t=smooth(age/(action.duration||1)),target=action.target?local(a,action.target):carry;
 let cup={...carry},tilt=0;
 if(action.kind==='take')cup=blend(target,carry,t);
 if(action.kind==='place'||action.kind==='offer')cup=blend(carry,target,t);
 if(a.staff==='barista'&&['take','place'].includes(action.kind)){
  // Withdraw under the portafilter first. Lower only once the whole cup has
  // cleared the drip tray and the stone counter; placement reverses that path.
  const progress=Math.max(0,Math.min(1,age/(action.duration||1))),u=action.kind==='take'?progress:1-progress;
  const clear={x:carry.x,y:target.y+.003,z:carry.z};
  cup=u<.68?blend(target,clear,smooth(u/.68)):blend(clear,carry,smooth((u-.68)/.32));
 }
 if(action.kind==='sip'){
  const amount=age<1.5?smooth(age/1.5):age<3?1:1-smooth((age-3)/1.5);
  cup=blend(target,{x:.11,y:1.46,z:.36},amount);tilt=-.25*amount;
 }
 const typing=action.kind==='type',making=action.kind==='make',holding=!!a.coffeeHeld;
 if(action.kind==='walk'&&!holding)return null;
 const press=smooth((age-.5)/.5)*(1-smooth((age-1.6)/.5));
 const right=holding?{x:cup.x-.09,y:cup.y-.055,z:cup.z-.02}:typing?{x:.18,y:1.02+Math.sin(age*7.1)*.012,z:.43}:making?blend({x:.30,y:.81,z:.08},target,press):{x:.30,y:.81,z:.08};
 const left=typing?{x:-.18,y:1.02+Math.sin(age*6.3+1)*.014,z:.43}:{x:-.30,y:.81,z:.06};
 const physical=holding&&a.coffeeHeld.physical,worldAngle=a.angle+(a.coffeeHeld?.relativeAngle||0);
 const held=holding?{...cup,tilt,fill:a.coffeeHeld.fill,physical,worldAngle}:null;
 return{amount:1,pitch:typing?.14:making?.13:0,right:physical?coffeeGrip(a,held):right,left,cup:held,apron:a.staff==='barista'};
}

// One ambient routine, never a visitor or a camera subject. Only the lift's
// transport queue is shared with guests. All journeys are ordinary paths.
export class StaffCoffee{
 constructor(staff,lift,{firstBreak=90,drinkSeconds=80,breakSeconds=210}={}){
  this.staff=staff;this.lift=lift;this.firstBreak=firstBreak;this.drinkSeconds=drinkSeconds;this.breakSeconds=breakSeconds;
  this.phase='idle';this.started=0;this.nextAt=firstBreak;this.cycles=0;this.deferred=0;this.cancelled=false;this.gate={open:0};this.cup={owner:'cafe',fill:0};this.others=[];
 }
 get time(){return this.staff.time;}
 get elapsed(){return this.time-this.started;}
 setLayout(layout){
  this.layout=layout;if(!layout.info||!layout.lift)return;
  this.points=coffeeLayout(layout.info,layout.cafe);this.barista=this.staff.workers.find(a=>a.staff==='barista');this.barista.coffeeParticipant=true;
  if(!this.actor){this.actor={...layout.info.attendant,...this.points.home,floorHeight:ground,staff:'reception',path:[],speed:1.5,phase:'staff_task',walked:0,moving:false,goal:this.points.home};this.action(this.actor,'type');}
  layout.info.attendant=this.actor;layout.info.staffGate=this.gate;layout.info.coffee=this.cup;
  this.cup.outlets=coffeeStation(layout.cafe).outlets;
  this.lift.registerStaff(this.actor,{walk:(a,p)=>this.walk(a,p),arrive:(a,floor)=>{
   if(floor===1){this.set('to_coffee');this.walk(a,this.points.pickup);this.barista.coffeeDuty=true;this.walk(this.barista,this.points.service);}
   else{this.set('return_gate');this.walk(a,this.points.outside);}
  }});
  this.updateCup();
 }
 owns(a){return a===this.barista&&!!a.coffeeDuty;}
 action(a,kind,target=null,duration=1){a.coffeeAction={kind,target:target?{...target}:null,duration,at:this.time,age:0};}
 set(phase){this.phase=phase;this.started=this.time;}
 turn(a,p,dt){const heading=Math.atan2(p.x-a.x,p.z-a.z);const delta=Math.atan2(Math.sin(heading-a.angle),Math.cos(heading-a.angle));a.angle+=Math.max(-dt*2.7,Math.min(dt*2.7,delta*Math.min(1,dt*6)));}
 free(a,p){return(a.floorHeight??ground)>3?upperWalkable(this.layout.upper,p.x,p.z,a.radius):walkable(this.layout,p.x,p.z,a.radius);}
 nearby(a){return this.others.filter(b=>b!==a&&sameLevel(a,b)).map(b=>({...visualPosition(b),radius:b.radius}));}
 plan(a,goal){const find=obstacles=>(a.floorHeight??ground)>3?upperRoute(this.layout.upper,a,goal,obstacles):route(this.layout,a,goal,obstacles);const planned=find(this.nearby(a));return planned.length?planned:find([]);}
 walk(a,goal,path=null){a.goal={...goal};a.path=path||this.plan(a,goal);a.phase='staff_coffee_walk';a.moving=false;a.coffeeRetry=this.time+1;a.coffeeProgress={x:a.x,z:a.z,at:this.time};this.action(a,'walk');}
 arrived(a){return !a.path.length&&distance(a,a.goal)<.075;}
 move(a,dt,privatePath=false){
  if(!a.path.length){if(!this.arrived(a)&&this.time>=a.coffeeRetry){a.path=this.plan(a,a.goal);a.coffeeRetry=this.time+1;}return;}
  const next=a.path[0],d=distance(a,next);if(d<.006){a.path.shift();return;}
  const step=Math.min(d,a.speed*dt),heading=Math.atan2(next.x-a.x,next.z-a.z),nearby=this.nearby(a);
  for(const offset of privatePath?[0]:[0,.35,-.35,.7,-.7,1.1,-1.1]){
   const angle=heading+offset,p={x:a.x+Math.sin(angle)*step,z:a.z+Math.cos(angle)*step};
   if((privatePath||this.free(a,p))&&!nearby.some(b=>distance(p,b)<a.radius+b.radius+.045)){
    a.x=p.x;a.z=p.z;a.walked+=step;a.moving=true;this.turn(a,{x:a.x+Math.sin(angle),z:a.z+Math.cos(angle)},dt);break;
   }
  }
  if(!privatePath&&this.time-a.coffeeProgress.at>2){
   if(distance(a,a.coffeeProgress)<.25)a.path=this.plan(a,a.goal);
   a.coffeeProgress={x:a.x,z:a.z,at:this.time};
  }
 }
 assignCup(owner){
  this.cup.owner=owner;
  for(const a of[this.actor,this.barista]){
   if(owner===a.id)a.coffeeHeld=this.cup;
   else if(a.coffeeHeld===this.cup)a.coffeeHeld=null;
  }
 }
 updateCup(){
  if(!this.points)return;
  this.cup.position=this.cup.owner===this.actor.id?heldCoffeePosition(this.actor):this.cup.owner===this.barista.id?heldCoffeePosition(this.barista):this.cup.owner==='desk'?this.points.deskCup:this.cup.owner==='front'?this.points.frontCup:this.points.cafeCup;
 }
 releaseBarista(){
  const a=this.barista;a.coffeeDuty=false;a.coffeeAction=null;a.coffeeHeld=null;a.path=[];a.phase='staff_task';a.task='serve';a.goal=a.jobs[0];a.jobIndex=0;a.started=this.time;a.waitUntil=this.time+5;
 }
 beginRide(direction){
  const a=this.barista,lane=this.layout.cafe.escalators.find(e=>e.direction===direction),entry=direction===1?lane.lower:lane.upper;
  // Guests already approaching or standing on the first tread have priority.
  if(this.others.some(b=>b!==a&&sameLevel(a,b)&&distance(b,entry)<1.9))return false;
  a.transport=lane.id;a.phase='staff_escalator';a.path=[];this.set(direction===1?'escalator_up':'escalator_down');return true;
 }
 escalator(dt){
  const a=this.barista,lane=this.layout.cafe.escalators.find(e=>e.id===a.transport),end=lane.direction===1?lane.upper:lane.lower;
  this.turn(a,{x:a.x,z:a.z-lane.direction},dt);
  const z=a.z-lane.direction*Math.min(Math.abs(end.z-a.z),ESCALATOR_SPEED*dt),p={...a,z,floorHeight:escalatorSurface(z,this.lift.sim.time,lane.direction)};
  if(this.others.some(b=>b!==a&&sameLevel(p,b)&&distance(p,visualPosition(b))<a.radius+b.radius+.045))return;
  a.z=z;a.floorHeight=p.floorHeight;a.moving=false;
  if(Math.abs(z-end.z)<.001){a.transport=null;a.floorHeight=lane.direction===1?CAFE_FLOOR:ground;
   if(lane.direction===1){this.set('return_cafe');this.walk(a,this.points.service);}
   else{this.set('collect_cup');this.walk(a,this.points.collection);}
  }
 }
 step(dt,visitors,obstacles){
  if(!this.actor||!this.layout?.lift)return;
  const a=this.actor,b=this.barista,p=this.points;
  this.others=[...visitors,...this.staff.actors,...obstacles,a];a.moving=false;if(this.owns(b))b.moving=false;
  for(const person of[a,b])if(person.coffeeAction)person.coffeeAction.age=this.time-person.coffeeAction.at;
  const gateOpen=['exit_gate','return_inside'].includes(this.phase);
  this.gate.open+=Math.sign(Number(gateOpen)-this.gate.open)*Math.min(Math.abs(Number(gateOpen)-this.gate.open),dt/1.1);
  if(a.liftTrip){
   if(!this.lift.step(a,dt,this.others))this.move(a,dt);
   this.updateCup();return;
  }
  switch(this.phase){
   case 'idle':
    this.turn(a,{x:a.x,z:a.z+1},dt);
    if(this.time>=this.nextAt&&!this.staff.orders?.busy&&!this.staff.orders?.waiting&&!visitors.some(v=>v.infoVisit||v.intent?.support)){
     this.set('exit_gate');this.walk(a,p.outside,[p.inside,p.outside]);
    }break;
   case 'exit_gate':
    if(this.gate.open>.98)this.move(a,dt,true);
    if(this.arrived(a)){this.set('up_call');a.path=[];}break;
   case 'up_call':
    if(this.lift.request(a,0))this.set('going_up');break;
   case 'to_coffee':
    this.move(a,dt);this.move(b,dt);
    if(this.arrived(a)&&this.arrived(b)){this.set('brew');this.action(b,'make',p.brewControl);this.action(a,'wait');}
    else if(this.elapsed>100){this.cancelled=true;this.deferred++;this.releaseBarista();this.set('down_call');}
    break;
   case 'brew':
    this.turn(a,b,dt);this.turn(b,{x:b.x,z:b.z-1},dt);
    Object.assign(this.cup,coffeeBrew(this.elapsed));
    if(this.elapsed>COFFEE_BREW.take){this.cup.fill=1;this.cup.flow=0;this.assignCup(b.id);this.action(b,'take',p.cafeCup,1.3);this.set('barista_take');}break;
   case 'barista_take':
    if(this.elapsed>1.3){this.set('offer');this.action(b,'offer',{x:(a.x+b.x)/2,y:CAFE_FLOOR+1.52,z:(a.z+b.z)/2},1.6);}break;
   case 'offer':
    this.turn(b,a,dt);
    if(this.elapsed>2.5){const point=heldCoffeePosition(b);this.assignCup(a.id);this.action(a,'take',point,1.2);this.action(b,'wait');this.set('receive');}break;
   case 'receive':
    if(this.elapsed>1.2){this.releaseBarista();this.set('down_call');}break;
   case 'down_call':
    if(this.lift.request(a,1))this.set('going_down');break;
   case 'return_gate':
    this.move(a,dt);if(this.arrived(a)){this.set('return_inside');this.walk(a,p.home,[p.inside,p.home]);}break;
   case 'return_inside':
    if(this.gate.open>.98)this.move(a,dt,true);
    if(this.arrived(a)){
     if(this.cancelled){this.cancelled=false;this.nextAt=this.time+this.breakSeconds;this.set('idle');this.action(a,'type');}
     else{this.set('desk_place');this.action(a,'place',p.deskCup,1.6);}
    }break;
   case 'desk_place':
    this.turn(a,{x:a.x,z:a.z+1},dt);
    if(this.elapsed>1.6){this.assignCup('desk');this.action(a,'type');this.set('drinking');}break;
   case 'drinking':{
    const position=this.elapsed%16,held=position>=10&&position<14.5;
    if(held&&this.cup.owner==='desk'){this.assignCup(a.id);this.action(a,'sip',p.deskCup,4.5);}
    if(!held&&this.cup.owner===a.id){this.assignCup('desk');this.cup.fill=Math.max(0,1-Math.floor(this.elapsed/16+1)/(this.drinkSeconds/16));this.action(a,'type');}
    if(this.elapsed>=this.drinkSeconds){this.cup.fill=0;this.assignCup(a.id);this.action(a,'take',p.deskCup,1.2);this.set('empty_pickup');}break;
   }
   case 'empty_pickup':
    if(this.elapsed>1.2){this.set('to_front');this.walk(a,p.frontStand,[p.frontStand]);}break;
   case 'to_front':
    this.move(a,dt,true);if(this.arrived(a)){this.set('front_place');this.action(a,'place',p.frontCup,1.6);}break;
   case 'front_place':
    this.turn(a,{x:a.x,z:a.z+1},dt);
    if(this.elapsed>1.6){this.assignCup('front');this.set('return_work');this.walk(a,p.home,[p.home]);}break;
   case 'return_work':
    this.move(a,dt,true);if(this.arrived(a)&&!this.staff.orders?.busy){this.action(a,'type');b.coffeeDuty=true;this.set('to_down');this.walk(b,this.layout.cafe.escalators[1].upper);}break;
   case 'to_down':
    this.turn(a,{x:a.x,z:a.z+1},dt);this.move(b,dt);if(this.arrived(b))this.beginRide(-1);break;
   case 'escalator_down':case 'escalator_up':this.escalator(dt);break;
   case 'collect_cup':
    this.move(b,dt);if(this.arrived(b)){this.set('collect');this.action(b,'wait');}break;
   case 'collect':
    this.turn(b,p.frontCup,dt);
    if(this.elapsed>1){this.assignCup(b.id);this.action(b,'take',p.frontCup,1.6);this.set('collected');}break;
   case 'collected':
    if(this.elapsed>1.6){this.set('to_up');this.walk(b,this.layout.cafe.escalators[0].lower);}break;
   case 'to_up':
    this.move(b,dt);if(this.arrived(b))this.beginRide(1);break;
   case 'return_cafe':
    this.move(b,dt);if(this.arrived(b)){this.set('wash_place');this.action(b,'place',p.cafeCup,1.6);}break;
   case 'wash_place':
    this.turn(b,p.cafeCup,dt);
    if(this.elapsed>1.6){this.assignCup('cafe');this.releaseBarista();this.cycles++;this.nextAt=this.time+this.breakSeconds+(this.cycles*37%91);this.set('idle');}break;
  }
  // The receptionist keeps working while the server collects and returns.
  if(['to_down','escalator_down','collect_cup','collect','collected','to_up','escalator_up','return_cafe','wash_place'].includes(this.phase))this.turn(a,{x:a.x,z:a.z+1},dt);
  this.updateCup();
 }
 get state(){return{phase:this.phase,elapsed:this.elapsed,nextAt:this.nextAt,cycles:this.cycles,deferred:this.deferred,gate:this.gate.open,cup:{owner:this.cup.owner,fill:this.cup.fill,position:this.cup.position},receptionist:this.actor?{x:this.actor.x,z:this.actor.z,floorHeight:this.actor.floorHeight,phase:this.actor.phase,transport:this.actor.transport}:null};}
}
