import {prepareGrid,searchGrid} from './mall-navigation.js';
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

export function caretakerPose(actor,time){
  if(!actor.caretaker)return null;
  const age=time-(actor.sweepStarted??time),duration=actor.sweepDuration||10;
  const amount=actor.phase==='sweeping'?smooth(age/.8)*smooth((duration-age)/.8):0;
  const sweep=Math.sin(age*Math.PI*1.2)*amount;
  const mix=(a,b)=>a+(b-a)*amount;
  const bottom={x:mix(.46,.22+sweep*.34),y:mix(.37,.22),z:mix(.18,.88)};
  const top={x:mix(.36,.02+sweep*.12),y:mix(1.58,1.43),z:mix(.08,.34)};
  const grip=t=>({x:bottom.x+(top.x-bottom.x)*t,y:bottom.y+(top.y-bottom.y)*t,z:bottom.z+(top.z-bottom.z)*t});
  const upper=grip(.75),left={x:mix(-.31,upper.x),y:mix(.78,upper.y),z:mix(0,upper.z)};
  return{amount,sweep,bottom,top,left,right:grip(.46)};
}
