import {route,clearPath} from './mall-layout.js';
import {browsingWalkable,smooth,visualPosition} from './mall-leisure.js';
import {browsingRoute} from './mall-browsing.js';
import {upperWalkable,upperRoute,upperClear} from './mall-upper-layout.js';
import {CAFE_FLOOR,sameLevel,coffeeStation} from './mall-cafe-layout.js';
import {StaffCoffee,coffeePose} from './mall-staff-coffee.js';
import {gaitSwing,gaitProfile} from './mall-gait.js';
import {updateGait} from './mall-walking.js';
import {CafeOrders} from './mall-cafe-orders.js';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const job=(id,x,z,look,task='check')=>({id,x,z,look,task});

export function staffJobs(layout,role){
  if(role==='barista'){
    const station=coffeeStation(layout.cafe);
    return[
    job('coffee',station.service.x,station.service.z,station.cup,'serve'),
    job('west-table',-11.2,-14,{x:-13,z:-14},'collect'),
    job('counter-end',-6,-17.05,{x:-7.1,z:-18.3},'serve'),
    job('east-table',-6.9,-14,{x:-8.5,z:-14},'collect')
  ];}
  if(role==='gallery')return[
    job('west-window',-14.3,7.7,{x:-14.3,z:11}),
    job('west-gallery',-14.3,-8.1,{x:-12.5,z:-7}),
    job('rear-gallery',0,-18.2,{x:0,z:-17}),
    job('east-window',14.3,7.7,{x:14.3,z:11}),
    job('east-gallery',14.3,3,{x:12.5,z:3}),
    job('rear-return',0,-18.2,{x:0,z:-17})
  ];
  return[
    job('front-west',-7.1,7.2,{x:-8.5,z:7.6}),
    job('west-aisle',-10.2,2.4,{x:-12.5,z:2.4}),
    job('west-display',-5.3,6.5,{x:-8.5,z:7.6}),
    job('front-east',3.4,7.4,{x:8.5,z:7.6}),
    job('east-display',10.3,7.2,{x:8.5,z:7.6}),
    job('entrance-check',3.4,6.4,{x:0,z:10.6})
  ];
}

// Permanent house staff has no visitor session, heartbeat or analytics event.
// Its actors share physical clearance with guests, but not their camera focus.
export class MallStaff{
  constructor({canRelocate=()=>true,lift=null,coffee={},cafe=null}={}){
    this.time=0;this.canRelocate=canRelocate;
    this.workers=['barista','floor','gallery'].map((role,i)=>({id:'ambient:'+role,staff:role,seed:[263,318,477][i],scale:1.4,radius:.56,
      floorHeight:role==='floor'?.065:CAFE_FLOOR,angle:0,walked:0,moving:false,phase:'staff_task',path:[],jobIndex:0,completed:0,blocked:0,progressAt:0,speed:[1.25,1.8,1.45][i]}));
    this.coffee=lift?new StaffCoffee(this,lift,coffee):null;
    this.orders=cafe&&this.coffee?new CafeOrders(this,cafe):null;
  }
  free(a,x,z){return a.staff==='floor'?browsingWalkable(this.layout,x,z,a.radius):upperWalkable(this.layout.upper,x,z,a.radius);}
  plan(a,goal,obstacles=[]){
    if(a.staff!=='floor')return upperRoute(this.layout.upper,a,goal,obstacles);
    return browsingRoute(this.layout,a,goal,route(this.layout,a,goal,obstacles,browsingWalkable),false);
  }
  clear(a,p,q){return a.staff==='floor'?clearPath(this.layout,p,q,a.radius):upperClear(this.layout.upper,p,q,a.radius);}
  setLayout(layout){
    this.layout=layout;
    for(const a of this.workers){
      a.jobs=staffJobs(layout,a.staff).filter(p=>this.free(a,p.x,p.z));
      if(!a.jobs.length)continue;
      if(this.coffee?.owns(a)||this.orders?.owns(a))continue;
      if(a.x===undefined||!this.free(a,a.x,a.z)&&this.canRelocate(a)){
        Object.assign(a,{x:a.jobs[0].x,z:a.jobs[0].z,jobIndex:0,path:[],phase:'staff_task',task:a.jobs[0].task,goal:a.jobs[0],started:this.time,waitUntil:this.time+4+(a.seed%5)});
        a.progressPosition={x:a.x,z:a.z};
      }else if(a.path.length){const goal=a.jobs.find(p=>p.id===a.goal?.id)||a.jobs[0];a.goal=goal;a.path=this.plan(a,goal);}
    }
    this.coffee?.setLayout(layout);
  }
  next(a,others){
    for(let i=0;i<a.jobs.length;i++){
      a.jobIndex=(a.jobIndex+1)%a.jobs.length;const goal=a.jobs[a.jobIndex];
      if(others.some(b=>distance(goal,visualPosition(b))<a.radius+b.radius+.3))continue;
      const path=this.plan(a,goal,others.map(b=>({...visualPosition(b),radius:b.radius})));if(!path.length)continue;
      a.goal=goal;a.path=path;a.phase='staff_walk';a.blocked=0;a.progressAt=this.time;a.progressPosition={x:a.x,z:a.z};return;
    }
    a.phase='staff_wait';a.path=[];a.waitUntil=this.time+2.5;
  }
  advance(dt,visitors=[],obstacles=[]){
    const elapsed=Math.min(Math.max(0,dt),.2),actors=[...this.actors,...(this.coffee?.actor?[this.coffee.actor]:[])];
    const walked=new Map(actors.map(a=>[a,a.walked||0]));
    let remaining=elapsed;
    while(remaining>0){const step=Math.min(remaining,.025);this.step(step,visitors,obstacles);remaining-=step;}
    if(elapsed>0)for(const a of actors)updateGait(a,(a.walked||0)-walked.get(a),elapsed);
  }
  step(dt,visitors,obstacles){
    this.time+=dt;if(!this.layout)return;
    for(const a of this.actors){
      if(this.coffee?.owns(a)||this.orders?.owns(a))continue;
      a.moving=false;
      const others=[...visitors,...this.actors,...obstacles,...(this.coffee?.actor?[this.coffee.actor]:[])].filter(b=>b!==a&&sameLevel(a,b));
      const turn=heading=>{a.angle+=Math.atan2(Math.sin(heading-a.angle),Math.cos(heading-a.angle))*Math.min(1,dt*5);};
      if(!a.path.length){
        if(a.phase==='staff_walk'){
          a.phase='staff_task';a.task=a.goal.task;a.started=this.time;a.waitUntil=this.time+(a.staff==='barista'?7:4)+((a.seed+a.completed*7)%7);a.completed++;
        }
        if(a.goal?.look)turn(Math.atan2(a.goal.look.x-a.x,a.goal.look.z-a.z));
        if(this.time>=a.waitUntil)this.next(a,others);
        continue;
      }
      let next=a.path[0],d=distance(a,next);
      if(d<.035&&(a.path.length===1||this.clear(a,a,a.path[1]))){a.path.shift();if(!a.path.length)continue;next=a.path[0];d=distance(a,next);}
      const heading=Math.atan2(next.x-a.x,next.z-a.z),length=Math.min(d,a.speed*dt);
      let moved=false;
      for(const offset of[0,.4,-.4,.8,-.8,1.15,-1.15]){
        const angle=heading+offset,p={x:a.x+Math.sin(angle)*length,z:a.z+Math.cos(angle)*length};
        if(!this.free(a,p.x,p.z)||others.some(b=>distance(p,b)<a.radius+b.radius+.045||distance(p,visualPosition(b))<a.radius+b.radius+.045))continue;
        a.x=p.x;a.z=p.z;a.walked+=length;a.moving=true;a.blocked=0;turn(angle);moved=true;break;
      }
      if(!moved)a.blocked+=dt;
      if(this.time-a.progressAt>1.8){
        if(distance(a,a.progressPosition)<.3){
          const path=this.plan(a,a.goal,others.map(b=>({...visualPosition(b),radius:b.radius})));
          if(path.length)a.path=path;else this.next(a,others);
        }
        a.progressAt=this.time;a.progressPosition={x:a.x,z:a.z};
      }
      if(a.blocked>3)this.next(a,others);
    }
    this.coffee?.step(dt,visitors,obstacles);
    this.orders?.step(dt);
  }
  get actors(){return this.workers.filter(a=>a.x!==undefined&&a.jobs?.length);}
  get state(){return this.actors.map(a=>({id:a.id,role:a.staff,x:a.x,z:a.z,floorHeight:a.floorHeight,phase:a.phase,task:a.task,moving:a.moving,completed:a.completed,goal:a.goal?.id}));}
}

function staffElbow(hand,side){
  const shoulder={x:side*.195,y:1.245,z:0},dx=hand.x-shoulder.x,dy=hand.y-shoulder.y,dz=hand.z;
  const distance=Math.hypot(dx,dy,dz),axis={x:dx/distance,y:dy/distance,z:dz/distance};
  const guide={x:side*.13,y:-.3,z:-.05},projection=guide.x*axis.x+guide.y*axis.y+guide.z*axis.z;
  const bend={x:guide.x-axis.x*projection,y:guide.y-axis.y*projection,z:guide.z-axis.z*projection};
  const radius=Math.sqrt(Math.max(0,.35**2-(distance/2)**2))/Math.hypot(bend.x,bend.y,bend.z);
  return{x:(shoulder.x+hand.x)/2+bend.x*radius,y:(shoulder.y+hand.y)/2+bend.y*radius,z:hand.z/2+bend.z*radius};
}
function staffArms(pose){return{...pose,leftElbow:staffElbow(pose.left,-1),rightElbow:staffElbow(pose.right,1)};}

export function staffPose(a,time){
  if(!a.staff)return null;
  if(a.coffeeAction){
    const pose=coffeePose(a);if(!pose||a.staff!=='barista')return pose;
    if(pose.cup&&!pose.cup.physical)pose.right={x:pose.cup.x+.137,y:pose.cup.y+.005,z:pose.cup.z};
    return staffArms(pose);
  }
  const age=time-(a.started??time),duration=(a.waitUntil??time)-(a.started??time),working=a.phase==='staff_task';
  const amount=working?smooth(age/.8)*smooth((duration-age)/.8):0;
  if(a.staff==='barista'){
    const swing=gaitSwing(a),elbow=gaitProfile(a).elbow;
    const rest={left:{x:-.30,y:.78,z:Math.sin(swing)*-.34},right:{x:.30,y:.78,z:Math.sin(-swing)*-.34}};
    const presenting=working&&!a.coffeeParticipant;
    if(!presenting)return{...rest,amount:0,pitch:0,
      leftElbow:{x:-.31,y:1.035,z:rest.left.z*.48+elbow},rightElbow:{x:.31,y:1.035,z:rest.right.z*.48+elbow}};
    const reach=(.5-.5*Math.cos(Math.max(0,age-.8)*1.1))*.07;
    const cup={x:-.025,y:1.08,z:.43+reach,tilt:0,fill:1,saucer:true,latte:true};
    return staffArms({amount,pitch:.10*amount,cup,
      left:{x:cup.x-.045,y:cup.y-.124,z:cup.z},right:{x:cup.x+.137,y:cup.y+.005,z:cup.z},supportingSaucer:true});
  }
  if(a.staff==='floor'||a.staff==='gallery'){
    if(working&&amount>.01){
      const tablet={x:0,y:.99,z:.41,tilt:.85},tap=(.5+.5*Math.sin(age*3.2))*.008;
      return staffArms({amount,pitch:.16*amount,tablet,
        left:{x:-.195,y:tablet.y-.006,z:tablet.z},right:{x:.195,y:tablet.y+tap,z:tablet.z}});
    }
    const swing=gaitSwing(a),z=Math.sin(swing)*.34,elbow=gaitProfile(a).elbow;
    return{amount:0,pitch:0,left:{x:-.30,y:.78,z:-z},right:{x:.30,y:.78,z},
      leftElbow:{x:-.31,y:1.035,z:-z*.48+elbow},rightElbow:{x:.31,y:1.035,z:z*.48+elbow}};
  }
  return{amount,pitch:amount*.18,left:{x:-.13,y:1.02,z:.35},right:{x:.13+Math.sin(age*2.7)*.035*amount,y:1.07,z:.38},clipboard:true};
}
