import {prepareGrid,searchGrid} from './mall-navigation.js';
import {updateGait} from './mall-walking.js';
const contains=(r,x,z,pad=0)=>x>=r.x0-pad&&x<=r.x1+pad&&z>=r.z0-pad&&z<=r.z1+pad;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const clearance=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[.71,.71],[-.71,.71],[.71,-.71],[-.71,-.71]];
const visitorApproach=layout=>({x0:-2.25,x1:2.25,z0:layout.entrance.z,z1:Math.min(19.6,Math.max(layout.spawn.z,layout.exit.z)+1.4)});
function segmentInterval(r,a,b,pad=0){
  let low=0,high=1;
  for(const [axis,min,max] of[['x',r.x0-pad,r.x1+pad],['z',r.z0-pad,r.z1+pad]]){
    const delta=b[axis]-a[axis];
    if(Math.abs(delta)<1e-10){if(a[axis]<min||a[axis]>max)return null;continue;}
    const t0=(min-a[axis])/delta,t1=(max-a[axis])/delta;
    low=Math.max(low,Math.min(t0,t1));high=Math.min(high,Math.max(t0,t1));
    if(low>high)return null;
  }
  return[low,high];
}

export function outsideWalkable(layout,x,z,radius=.5){
  const nav=layout.exterior?.navigation;if(!nav)return false;
  // Keep the doorway and the entire live arrival/departure lane clear. Cross
  // the wider forecourt, yielding to visitors on the longer approach.
  if(contains(visitorApproach(layout),x,z,radius))return false;
  if(layout.shell.rectangles.some(r=>contains(r,x,z,radius+.45)))return false;
  if(nav.obstacles.some(r=>contains(r,x,z,radius)))return false;
  // Sample the whole foot clearance, including paving joins and inside corners.
  for(const [dx,dz] of clearance){
    if(!nav.paved.some(r=>contains(r,x+dx*radius,z+dz*radius)))return false;
  }
  return true;
}

function outdoorPaths(layout){
  const bounds=layout.exterior,step=.6,margin=.54,minX=bounds.left+1,minZ=bounds.back+1;
  const width=Math.ceil((bounds.right-1-minX)/step)+1,height=Math.ceil((bounds.front-minZ)/step)+1;
  const free=new Uint8Array(width*height),point=id=>({x:minX+id%width*step,z:minZ+Math.floor(id/width)*step});
  for(let id=0;id<free.length;id++){const p=point(id);free[id]=Number(outsideWalkable(layout,p.x,p.z,margin));}
  function clear(a,b){
    if(segmentInterval(visitorApproach(layout),a,b,margin))return false;
    if(layout.shell.rectangles.some(r=>segmentInterval(r,a,b,.45+margin)))return false;
    if(bounds.navigation.obstacles.some(r=>segmentInterval(r,a,b,margin)))return false;
    // Cover the complete segment with paving intervals. Discrete samples can
    // miss a very short cut across a stepped corner or a narrow piece of furniture.
    for(const [dx,dz] of clearance){
      const start={x:a.x+dx*margin,z:a.z+dz*margin},end={x:b.x+dx*margin,z:b.z+dz*margin};
      if(bounds.navigation.paved.some(r=>contains(r,start.x,start.z)&&contains(r,end.x,end.z)))continue;
      const intervals=bounds.navigation.paved.map(r=>segmentInterval(r,start,end)).filter(Boolean).sort((a,b)=>a[0]-b[0]);
      let covered=0;
      for(const [low,high] of intervals){if(low>covered+1e-9)return false;covered=Math.max(covered,high);if(covered>=1)break;}
      if(covered<1)return false;
    }
    return true;
  }
  const cells=new Map();
  function cell(p){
    const key=p.x+':'+p.z;if(cells.has(key))return cells.get(key);
    const x=Math.round((p.x-minX)/step),z=Math.round((p.z-minZ)/step);let best=-1,near=Infinity;
    for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
      const xx=x+dx,zz=z+dz,id=zz*width+xx;
      if(xx<0||xx>=width||zz<0||zz>=height||!free[id])continue;
      const q=point(id),d=distance(p,q);if(d<near&&clear(p,q)){best=id;near=d;}
    }
    cells.set(key,best);if(cells.size>256)cells.delete(cells.keys().next().value);return best;
  }
  const grid=prepareGrid({width,height,free,point},clear);
  function route(from,to){
    if(clear(from,to))return[{...to}];
    const start=cell(from),end=cell(to);if(start<0||end<0)return[];
    const ids=searchGrid(grid,start,end);
    if(!ids.length)return [];
    const raw=ids.map(point);raw.push({...to});
    const path=[];let anchor=from,i=0;
    while(i<raw.length){
      let next=Math.min(raw.length-1,i+32);while(next>i&&!clear(anchor,raw[next]))next--;
      path.push(raw[next]);anchor=raw[next];i=next+1;
    }
    return path;
  }
  return{route,reachable(from,to){
    if(clear(from,to))return true;
    const a=cell(from),b=cell(to);return a>=0&&b>=0&&grid.regions[a]===grid.regions[b];
  }};
}

// Ambient staff has its own clock and route. It never enters the visitor
// simulation, analytics, activity director, click-to-follow or visitor audio.
export class MallCaretaker{
  constructor(){
    this.time=0;this.round=0;this.nextRound=5;this.paths=null;this.completed=0;
    this.worker={id:'ambient:caretaker',caretaker:true,seed:42,scale:1.35,radius:.5,floorHeight:.03,x:0,z:0,angle:Math.PI,walked:0,moving:false,phase:'off_duty',path:[]};
  }
  setLayout(layout){
    const previous=this.layout;this.layout=layout;this.paths=outdoorPaths(layout);
    this.home={x:1.8,z:layout.exterior.front-.75};
    this.stops=[];
    for(const wall of layout.shell.walls){
      const length=wall.end-wall.start;if(length<3)continue;
      const count=Math.max(1,Math.floor(length/5));
      for(let i=0;i<count;i++){
        const along=wall.start+length*(i+.5)/count;
        const x=(wall.axis==='x'?along:wall.line)-wall.nx*1.65,z=(wall.axis==='x'?wall.line:along)-wall.nz*1.65;
        if(z>layout.entrance.z-.2&&Math.abs(x)<4.8)continue;
        if(!outsideWalkable(layout,x,z)||!outsideWalkable(layout,x-wall.nx*.8,z-wall.nz*.8,.65))continue;
        this.stops.push({x,z,angle:Math.atan2(-wall.nx,-wall.nz)});
      }
    }
    if(!previous||!outsideWalkable(layout,this.worker.x,this.worker.z)){
      Object.assign(this.worker,this.home,{phase:'off_duty',moving:false,path:[]});this.nextRound=this.time+5;
    }else if(this.worker.phase!=='off_duty'){
      // Replan from the current position when a wing grows around the grounds.
      this.jobs=[this.home];this.sendNext();
    }
  }
  startRound(){
    const rects=this.layout.shell.rectangles,anchors=[
      {x:8,z:this.layout.entrance.z+1.65,count:1},
      {x:Math.max(...rects.map(r=>r.x1))+1.65,z:0,count:2},
      {x:0,z:Math.min(...rects.map(r=>r.z0))-1.65,count:2},
      {x:Math.min(...rects.map(r=>r.x0))-1.65,z:0,count:2},
      {x:-8,z:this.layout.entrance.z+1.65,count:1}
    ];
    // Cover every side before returning to the gate for a break. Keep the
    // perimeter order instead of regrouping all stops around the entrance.
    if(this.round%2)anchors.reverse();
    this.jobs=[];let from=this.worker;
    for(const anchor of anchors){
      const candidates=[...this.stops].sort((a,b)=>distance(a,anchor)-distance(b,anchor)),chosen=[];
      for(const stop of candidates){
        if([...this.jobs,...chosen].some(p=>distance(p,stop)<3)||!this.paths.reachable(from,stop))continue;
        chosen.push(stop);if(chosen.length===anchor.count)break;
      }
      while(chosen.length){chosen.sort((a,b)=>distance(a,from)-distance(b,from));from=chosen.shift();this.jobs.push(from);}
    }
    if(!this.jobs.length){this.nextRound=this.time+180;return;}
    this.jobs.push(this.home);this.round++;this.sendNext();
  }
  sendNext(){
    const a=this.worker;
    while(this.jobs?.length){
      this.destination=this.jobs.shift();a.path=this.paths.route(a,this.destination);
      if(a.path.length){a.phase='walking';return;}
    }
    a.phase='off_duty';a.moving=false;this.nextRound=this.time+150+(this.round%3)*35;
  }
  advance(dt,visitors=[]){
    const walked=this.worker.walked;this.step(dt,visitors);
    if(dt>0)updateGait(this.worker,this.worker.walked-walked,dt);
  }
  step(dt,visitors=[]){
    this.time+=dt;if(!this.paths)return;const a=this.worker;a.moving=false;
    const turn=angle=>{const delta=Math.atan2(Math.sin(angle-a.angle),Math.cos(angle-a.angle));a.angle+=delta*Math.min(1,dt*7);};
    if(a.phase==='off_duty'){if(this.time>=this.nextRound)this.startRound();return;}
    if(a.phase==='sweeping'){
      turn(this.destination.angle);
      if(this.time>=a.sweepStarted+a.sweepDuration){this.completed++;this.sendNext();}
      return;
    }
    const next=a.path[0];
    if(!next){
      if(this.destination===this.home){this.sendNext();return;}
      a.phase='sweeping';a.sweepStarted=this.time;a.sweepDuration=9+(this.completed%3)*2;return;
    }
    const dx=next.x-a.x,dz=next.z-a.z,d=Math.hypot(dx,dz);
    if(d<.015){a.x=next.x;a.z=next.z;a.path.shift();return;}
    turn(Math.atan2(dx,dz));
    // Let visitors pass first, especially while crossing the entrance forecourt.
    const look=Math.min(d,1.4),ahead={x:a.x+dx/d*look,z:a.z+dz/d*look};
    if(visitors.some(p=>distance(p,ahead)<1.6||distance(p,a)<1.3))return;
    const step=Math.min(d,dt*1.05);a.x+=dx/d*step;a.z+=dz/d*step;a.walked+=step;a.moving=true;
  }
  get actor(){return this.worker.phase==='off_duty'?null:this.worker;}
  get state(){const a=this.worker;return{phase:a.phase,x:a.x,z:a.z,round:this.round,completed:this.completed,moving:a.moving};}
}

export const CARETAKER_BROOM=Object.freeze({
  shaftLength:1.42,shaftRadius:.019,
  headWidth:.76,headHeight:.1,headDepth:.19,
  bristleWidth:.085,bristleHeight:.085,bristleDepth:.17,bristleY:-.07,
  groundY:.1075,cycle:2.2,pushFraction:.58,liftEnd:.68,returnEnd:.91,
  rightGrip:.92,leftGrip:.67,leftSlide:.08,armLength:.35,
});

const unit=v=>{const length=Math.hypot(v.x,v.y,v.z);return{x:v.x/length,y:v.y/length,z:v.z/length};};
// The socket leans toward the operator in the head's fore/aft plane, not
// sideways along its width. Technique references: docs/caretaker-sweeping.md.
const workAxis=unit({x:0,y:1,z:-1}),carryAxis=unit({x:-.1,y:.97,z:-.22});
const interpolate=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const subtract=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const offset=(p,d,n)=>({x:p.x+d.x*n,y:p.y+d.y*n,z:p.z+d.z*n});

export function caretakerBodyPoint(body,p){
  const y=p.y-.78,c=Math.cos(body.pitch),s=Math.sin(body.pitch);
  return{x:p.x,y:.78+body.y+y*c-p.z*s,z:body.z+y*s+p.z*c};
}

function broomRotation(direction){
  const x=workAxis.y*direction.z-workAxis.z*direction.y;
  const y=workAxis.z*direction.x-workAxis.x*direction.z;
  const z=workAxis.x*direction.y-workAxis.y*direction.x;
  const w=1+workAxis.x*direction.x+workAxis.y*direction.y+workAxis.z*direction.z;
  const length=Math.hypot(x,y,z,w);
  return{x:x/length,y:y/length,z:z/length,w:w/length};
}

function jointBetween(start,end,upper,lower,guide){
  const delta=subtract(end,start),length=Math.hypot(delta.x,delta.y,delta.z),direction=unit(delta);
  const along=dot(guide,direction);
  const bend=unit({x:guide.x-along*direction.x,y:guide.y-along*direction.y,z:guide.z-along*direction.z});
  const reach=(upper*upper-lower*lower+length*length)/(2*length);
  return offset(offset(start,direction,reach),bend,Math.sqrt(Math.max(0,upper*upper-reach*reach)));
}

function grippingArm(hand,shoulder,side,direction){
  const guide={x:side*.13,y:-.3,z:-.04},length=CARETAKER_BROOM.armLength;
  const elbow=jointBetween(shoulder,hand,length,length,guide);
  const towardWrist=subtract(elbow,hand),along=dot(towardWrist,direction);
  const radial=unit(offset(towardWrist,direction,-along)),palm=offset(hand,radial,.034);
  return{palm,radial,elbow:jointBetween(shoulder,palm,length,length,guide)};
}

export function caretakerPose(actor,time){
  if(!actor.caretaker)return null;
  const age=Math.max(0,time-(actor.sweepStarted??time)),duration=actor.sweepDuration||10;
  const amount=actor.phase==='sweeping'?smooth(age/.8)*smooth((duration-age)/.8):0;
  const cycle=(Math.max(0,age-.8)/CARETAKER_BROOM.cycle)%1;
  const pushing=cycle<=CARETAKER_BROOM.pushFraction,progress=cycle/CARETAKER_BROOM.pushFraction;
  // Lift before returning, then set the full bristle bed down before pushing.
  let stroke,lift;
  if(pushing){stroke=smooth(progress);lift=0;}
  else if(cycle<CARETAKER_BROOM.liftEnd){stroke=1;lift=.075*smooth((cycle-CARETAKER_BROOM.pushFraction)/(CARETAKER_BROOM.liftEnd-CARETAKER_BROOM.pushFraction));}
  else if(cycle<CARETAKER_BROOM.returnEnd){stroke=1-smooth((cycle-CARETAKER_BROOM.liftEnd)/(CARETAKER_BROOM.returnEnd-CARETAKER_BROOM.liftEnd));lift=.075;}
  else{stroke=0;lift=.075*(1-smooth((cycle-CARETAKER_BROOM.returnEnd)/(1-CARETAKER_BROOM.returnEnd)));}
  const contact=amount>.999999&&pushing;
  const floor=CARETAKER_BROOM.groundY-CARETAKER_BROOM.bristleY+CARETAKER_BROOM.bristleHeight/2;
  // Tip the carried broom forward beside the body, then place it in front.
  const place=smooth((amount-.15)/.85),tilt=smooth(amount/.55);
  // Lift around the upper grip, keeping the handle end below the chin.
  const y=workAxis.y-lift/(CARETAKER_BROOM.shaftLength*CARETAKER_BROOM.rightGrip);
  const workingDirection={x:0,y,z:-Math.sqrt(1-y*y)};
  const upper=offset({x:.12,y:floor,z:1.2+.26*stroke},workAxis,CARETAKER_BROOM.shaftLength*CARETAKER_BROOM.rightGrip);
  const workingBottom=offset(upper,workingDirection,-CARETAKER_BROOM.shaftLength*CARETAKER_BROOM.rightGrip);
  const bottom=interpolate({x:.72,y:.34,z:.18},workingBottom,place);
  const direction=unit(interpolate(carryAxis,workingDirection,tilt));
  const top=offset(bottom,direction,CARETAKER_BROOM.shaftLength);
  const body={y:-.015*amount,z:(-.04+.16*stroke)*amount,pitch:(.12+.04*stroke)*amount};
  const leftShoulder=caretakerBodyPoint(body,{x:-.195,y:1.245,z:0}),rightShoulder=caretakerBodyPoint(body,{x:.195,y:1.245,z:0});
  const leftGrip=CARETAKER_BROOM.leftGrip+CARETAKER_BROOM.leftSlide*stroke;
  const rightGrip=.64+(CARETAKER_BROOM.rightGrip-.64)*smooth((amount-.35)/.65);
  // Bring the free hand forward before reaching across to the placed handle.
  const grasp=smooth((amount-.65)/.35);
  const ready=interpolate({x:-.31,y:.78,z:0},{x:-.3,y:.96,z:.33},smooth(amount/.6));
  const left=interpolate(ready,interpolate(bottom,top,leftGrip),grasp);
  const right=interpolate(bottom,top,rightGrip);
  const l=grippingArm(left,leftShoulder,-1,direction),r=grippingArm(right,rightShoulder,1,direction);
  const feet={};
  for(const side of[-1,1]){
    const step=smooth(side===1?amount*2:(amount-.5)*2);
    const foot={x:side*(.13+.05*step),y:.2+.065*Math.sin(Math.PI*step),z:(side===1?-.14:.18)*step};
    const hip=caretakerBodyPoint(body,{x:side*.125,y:.79,z:0});
    const knee=jointBetween(hip,{x:foot.x,y:foot.y+.045,z:foot.z},.3,.3,{x:0,y:0,z:1});
    feet[side]={...foot,hip,knee:interpolate({x:side*.13,y:.48,z:0},knee,amount)};
  }
  return{amount,stroke,lift,contact,push:contact?Math.sin(progress*Math.PI)**2:0,bottom,top,left,right,leftGrip,rightGrip,
    body,feet,grasp,headPitch:.14*amount,rotation:broomRotation(direction),direction,leftShoulder,rightShoulder,
    leftPalm:interpolate(left,l.palm,grasp),rightPalm:r.palm,leftRadial:l.radial,rightRadial:r.radial,
    leftElbow:interpolate({x:-.31,y:1.035,z:-.02},l.elbow,amount),rightElbow:r.elbow};
}
