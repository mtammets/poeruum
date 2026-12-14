import {upperRoute,upperWalkable} from './mall-upper-layout.js';
import {sameLevel} from './mall-cafe-layout.js';
import {visualPosition} from './mall-leisure.js';
import {walkingSpeed} from './mall-walking.js';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const occupied=a=>({...visualPosition(a),radius:a.radius});

// A gallery trip is an activity of an existing visitor. Both directions use
// the shared escalators and the same pedestrian clearance as the cafe.
export class UpperTours{
  constructor(sim){this.sim=sim;}
  arrive(a,visit){
    const level=this.sim.layout.upper,balconies=level.stops.filter(s=>s.id.endsWith('balcony')),wings=level.stops.filter(s=>!s.id.endsWith('balcony'));
    const stops=[...balconies];if(wings.length)stops.push(wings[a.seed%wings.length]);
    a.cafeVisit=null;a.upperVisit={visit,stops,index:0,after:visit.after,blocked:0,progressAt:this.sim.time,position:{x:a.x,z:a.z}};
    this.walk(a,stops[0]||level.handoff);
  }
  walk(a,goal){
    const level=this.sim.layout.upper;
    if(goal.id){
      // Share a viewing area without assigning several people the same point.
      // Reservations include approaching guests, so they cannot surround the
      // first visitor while all trying to stand at the centre of a balcony.
      const others=[...this.sim.people,...this.sim.ambientObstacles].filter(b=>b!==a&&sameLevel(a,b)),options=[goal];
      for(const radius of[1.5,3])for(let i=0;i<8;i++)options.push({...goal,x:goal.x+Math.cos(i*Math.PI/4)*radius,z:goal.z+Math.sin(i*Math.PI/4)*radius});
      const available=options.find(p=>upperWalkable(level,p.x,p.z,a.radius)&&!others.some(b=>distance(p,occupied(b))<1.35||b.goal&&distance(p,b.goal)<1.35)&&upperRoute(level,a,p).length);
      if(available)goal=available;
    }
    a.goal=goal;a.phase='upper_walk';a.moving=false;a.path=upperRoute(level,a,goal);
    a.upperVisit.blocked=0;a.upperVisit.progressAt=this.sim.time;a.upperVisit.position={x:a.x,z:a.z};
  }
  redirect(a,goal,phase){
    if(!a.upperVisit)return false;
    a.upperVisit.after={goal,phase};a.targetShop=null;a.focusProduct=null;
    this.returnToCafe(a);
    return true;
  }
  returnToCafe(a){
    const v=a.upperVisit;a.upperVisit=null;a.cafeVisit={...v.visit,after:v.after};
    // Both activities share the whole upper navigation area. Join the ordered
    // stair queue directly instead of converging on one occupied waypoint.
    this.sim.cafe.leave(a);
  }
  step(a,dt,actors){
    const v=a.upperVisit;if(!v)return false;
    const sim=this.sim,level=sim.layout.upper;a.moving=false;
    if(a.phase==='upper_looking'){
      const target=a.lookAt?Math.atan2(a.lookAt.x-a.x,a.lookAt.z-a.z):a.angle;
      a.angle+=Math.atan2(Math.sin(target-a.angle),Math.cos(target-a.angle))*Math.min(1,dt*3);
      if(sim.time<a.waitUntil)return true;
      const next=v.stops[++v.index];if(!next){this.returnToCafe(a);return true;}this.walk(a,next);
    }
    const others=()=>actors.filter(b=>b!==a&&sameLevel(a,b)).map(occupied);
    if(!a.path.length){
      if(distance(a,a.goal)<.08){
        a.phase='upper_looking';a.lookAt=a.goal.look;a.waitUntil=sim.time+3+a.seed%4;
        a.visitedStops['upper:'+a.goal.id]=(a.visitedStops['upper:'+a.goal.id]||0)+1;
        sim.onMoment({type:'leisure',actor:a});
        return true;
      }
      v.blocked+=dt;if(v.blocked>1.5){a.path=upperRoute(level,a,a.goal,others());v.blocked=0;}return true;
    }
    if(sim.time-v.progressAt>1.6){
      if(distance(a,v.position)<.35){const path=upperRoute(level,a,a.goal,others());if(path.length)a.path=path;}
      v.progressAt=sim.time;v.position={x:a.x,z:a.z};
    }
    const next=a.path[0],d=distance(a,next);
    if(d<.025||a.path.length===1&&d<.08){a.path.shift();return true;}
    const heading=Math.atan2(next.x-a.x,next.z-a.z),length=Math.min(d,dt*walkingSpeed(a));
    for(const offset of[0,.35,-.35,.7,-.7,1.1,-1.1]){
      const angle=heading+offset,x=a.x+Math.sin(angle)*length,z=a.z+Math.cos(angle)*length;
      if(!upperWalkable(level,x,z,a.radius)||actors.some(b=>b!==a&&sameLevel(a,b)&&distance({x,z},occupied(b))<a.radius+b.radius+.045))continue;
      a.x=x;a.z=z;a.walked+=length;a.moving=true;v.blocked=0;
      a.angle+=Math.atan2(Math.sin(angle-a.angle),Math.cos(angle-a.angle))*Math.min(1,dt*8);return true;
    }
    v.blocked+=dt;if(v.blocked>1.5){const path=upperRoute(level,a,a.goal,others());if(path.length)a.path=path;v.blocked=0;}return true;
  }
  setLayout(){
    const level=this.sim.layout.upper;
    for(const a of this.sim.people)if(a.upperVisit){
      const v=a.upperVisit;v.stops=v.stops.map(s=>level.stops.find(p=>p.id===s.id)).filter(Boolean);
      this.walk(a,v.stops[v.index]||level.handoff);
    }
  }
}
