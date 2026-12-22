import {prepareGridSteps,searchGrid} from './mall-navigation.js';
import {finishPreparation,finishPreparationAsync} from './mall-preparation.js';
import {buildingShell,touchesShell,shopFootprint} from './mall-shell.js';
import {CAFE_FLOOR} from './mall-cafe-layout.js';

const inside=(r,x,z,pad=0)=>x>r.x0-pad&&x<r.x1+pad&&z>r.z0-pad&&z<r.z1+pad;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// Non-overlapping rectangles keep slabs and roof membranes free of doubled faces.
export function joinedRectangles(rectangles,holes=[]){
  const all=[...rectangles,...holes],xs=[...new Set(all.flatMap(r=>[r.x0,r.x1]))].sort((a,b)=>a-b),zs=[...new Set(all.flatMap(r=>[r.z0,r.z1]))].sort((a,b)=>a-b);
  const result=[];let previous=new Map();
  for(let j=0;j<zs.length-1;j++){
    const active=new Map(),z=(zs[j]+zs[j+1])/2;let first=null;
    for(let i=0;i<xs.length;i++){
      const x=(xs[i]+xs[i+1])/2,filled=i<xs.length-1&&rectangles.some(r=>inside(r,x,z))&&!holes.some(r=>inside(r,x,z));
      if(filled&&first===null)first=xs[i];
      if(!filled&&first!==null){const key=first+':'+xs[i],old=previous.get(key),r=old||{x0:first,x1:xs[i],z0:zs[j],z1:zs[j+1]};r.z1=zs[j+1];if(!old)result.push(r);active.set(key,r);first=null;}
    }
    previous=active;
  }
  return result;
}

// Only internal deck edges need a balustrade. Splitting on every footprint
// boundary prevents rails across joined openings, bridges and stair exits.
export function galleryEdges(rectangles,holes){
  const all=[...rectangles,...holes],xs=[...new Set(all.flatMap(r=>[r.x0,r.x1]))].sort((a,b)=>a-b),zs=[...new Set(all.flatMap(r=>[r.z0,r.z1]))].sort((a,b)=>a-b);
  const state=(x,z)=>!rectangles.some(r=>inside(r,x,z))?0:holes.some(r=>inside(r,x,z))?1:2,edges=[];
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
    const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2;if(state(x,z)!==2)continue;
    for(const [axis,line,start,end,a,b] of[['x',zs[j],xs[i],xs[i+1],x,zs[j]-.001],['x',zs[j+1],xs[i],xs[i+1],x,zs[j+1]+.001],['z',xs[i],zs[j],zs[j+1],xs[i]-.001,z],['z',xs[i+1],zs[j],zs[j+1],xs[i+1]+.001,z]]){
      if(state(a,b)===1)edges.push({axis,line,start,end});
    }
  }
  edges.sort((a,b)=>a.axis.localeCompare(b.axis)||a.line-b.line||a.start-b.start);
  const merged=[];for(const e of edges){const p=merged.at(-1);if(p&&p.axis===e.axis&&p.line===e.line&&Math.abs(p.end-e.start)<1e-8)p.end=e.end;else merged.push({...e});}
  return merged.map(e=>e.axis==='x'?{x0:e.start,x1:e.end,z0:e.line,z1:e.line}:{x0:e.line,x1:e.line,z0:e.start,z1:e.end});
}

export function makeUpperLayout(layout){
  const shell=buildingShell(layout,{upper:true}),cafe=layout.cafe;
  let voids=[{x0:-12.65,x1:12.65,z0:-10.4,z1:11},
    {x0:-2.55,x1:2.55,z0:-16,z1:-10.4},cafe.opening];
  if(layout.corner)voids.push(layout.corner.void);
  for(const wing of layout.wings){
    let start=wing.id==='north'?20:12.65;
    // Crossings sit between shop bays, never over their signs. They stay in
    // place when another bay is added, so a visitor cannot lose their floor.
    for(let centre=wing.first;centre<wing.end;centre+=10.2){
      const end=centre+3.5;
      if(wing.id==='north')voids.push({x0:-5.2,x1:5.2,z0:-end,z1:-start});
      else if(wing.id==='east')voids.push({x0:start,x1:end,z0:-5.2,z1:5.2});
      else voids.push({x0:-end,x1:-start,z0:-5.2,z1:5.2});
      start=centre+6.8;
    }
  }
  // The original escalator meets a short fixed landing. Keeping its rise and
  // endpoints also keeps the established riding and doorway compositions.
  // Street openings stop at the actual shop walls. A wing's rectangular
  // opening can otherwise cut through the shops beside its connection.
  voids=joinedRectangles(voids,[cafe.landing,...(layout.lift?[layout.lift.landing]:[]),...layout.shops.flatMap(shopFootprint)]);
  const decks=joinedRectangles(shell.rectangles,voids);
  const bounds={x0:Math.min(...shell.rectangles.map(r=>r.x0)),x1:Math.max(...shell.rectangles.map(r=>r.x1)),z0:Math.min(...shell.rectangles.map(r=>r.z0)),z1:Math.max(...shell.rectangles.map(r=>r.z1))};
  const stops=[{id:'east-balcony',x:14.3,z:7.7,look:{x:0,z:-1.3}},
    {id:'rear-balcony',x:0,z:-18.2,look:{x:0,z:-6}},
    {id:'west-balcony',x:-14.3,z:7.7,look:{x:0,z:-1.3}}];
  const benches=[],plants=[];
  for(const wing of layout.wings){
    const floor=layout.floors.find(f=>f.kind==='wing'&&(wing.id==='north'?f.x===0:Math.sign(f.x)===(wing.id==='east'?1:-1)));
    const end=wing.id==='north'?floor.z-floor.d/2+1.55:floor.x+(wing.id==='east'?1:-1)*(floor.w/2-1.55);
    const stop=wing.id==='north'?{id:wing.id,x:0,z:end,look:{x:0,z:end-3}}:{id:wing.id,x:end,z:0,look:{x:end+(wing.id==='east'?3:-3),z:0}};
    stops.push(stop);
    for(const side of[-1,1]){
      benches.push(wing.id==='north'?{x:side*8,z:end+4,angle:0,w:1.55,d:.64}:{x:end-(wing.id==='east'?4:-4),z:side*8,angle:Math.PI/2,w:1.55,d:.64});
      plants.push(wing.id==='north'?{x:side*8.4,z:end+6}:layout.corner&&wing.id==='east'&&side===-1?{x:end-1,z:-9.4}:{x:end-(wing.id==='east'?6:-6),z:side*8.4});
    }
  }
  const rectangles=[...(layout.lift?[layout.lift.footprint]:[]),cafe.counter,...cafe.fixtures,...cafe.seats.map(s=>({x0:s.hip.x-s.halfWidth,x1:s.hip.x+s.halfWidth,z0:s.hip.z-s.halfDepth,z1:s.hip.z+s.halfDepth})),
    ...benches.map(b=>({x0:b.x-(b.angle?b.d:b.w)/2,x1:b.x+(b.angle?b.d:b.w)/2,z0:b.z-(b.angle?b.w:b.d)/2,z1:b.z+(b.angle?b.w:b.d)/2}))];
  const circles=[...cafe.tables,...cafe.plants.map(p=>({...p,radius:.43})),...plants.map(p=>({...p,radius:.43}))];
  const railings=galleryEdges(shell.rectangles,voids).filter(r=>!(r.z0===cafe.opening.z0&&r.z1===cafe.opening.z0&&r.x0>=cafe.opening.x0&&r.x1<=cafe.opening.x1)).flatMap(r=>{
    const lift=layout.lift;
    if(!lift||Math.abs(r.z0-lift.footprint.z0)>1e-8||r.z0!==r.z1)return[r];
    const left=lift.x-lift.doorWidth/2,right=lift.x+lift.doorWidth/2;
    return[{...r,x1:Math.min(r.x1,left)},{...r,x0:Math.max(r.x0,right)}].filter(e=>e.x1>e.x0+1e-8);
  });
  return{floor:CAFE_FLOOR,shell,voids,decks,bounds,rectangles,circles,stops,benches,plants,railings,
    handoff:{x:11.1,z:-13.5},waiting:cafe.downWaiting.map(([x,z])=>({x,z}))};
}

export function upperWalkable(level,x,z,radius=.56){
  // Shared slab edges are continuous floor; only the union's outside wall
  // needs clearance. Strict rectangle interiors leave a crack at each join.
  if(!level.shell.rectangles.some(r=>x>=r.x0&&x<=r.x1&&z>=r.z0&&z<=r.z1)||touchesShell(level.shell.walls,x,z,radius))return false;
  if(level.voids.some(r=>inside(r,x,z,radius+.07))||level.rectangles.some(r=>inside(r,x,z,radius)))return false;
  return !level.circles.some(p=>Math.hypot(x-p.x,z-p.z)<p.radius+radius);
}

function hitsRectangle(a,b,r){
  let low=0,high=1;const dx=b.x-a.x,dz=b.z-a.z;
  if(Math.abs(dx)<1e-10){if(a.x<=r.x0||a.x>=r.x1)return false;}
  else{const t0=(r.x0-a.x)/dx,t1=(r.x1-a.x)/dx;low=Math.max(low,Math.min(t0,t1));high=Math.min(high,Math.max(t0,t1));}
  if(Math.abs(dz)<1e-10){if(a.z<=r.z0||a.z>=r.z1)return false;}
  else{const t0=(r.z0-a.z)/dz,t1=(r.z1-a.z)/dz;low=Math.max(low,Math.min(t0,t1));high=Math.min(high,Math.max(t0,t1));}
  return low<high-1e-10;
}
const grids=new WeakMap();
function gridFor(level,radius){return finishPreparation(gridSteps(level,radius));}
function* gridSteps(level,radius){
  let variants=grids.get(level);if(!variants){variants=new Map();grids.set(level,variants);}if(variants.has(radius))return variants.get(radius);
  const step=.3,{x0:minX,z0:minZ}=level.bounds,width=Math.ceil((level.bounds.x1-minX)/step)+1,height=Math.ceil((level.bounds.z1-minZ)/step)+1;
  const point=id=>({x:minX+id%width*step,z:minZ+Math.floor(id/width)*step}),free=new Uint8Array(width*height);
  for(let id=0;id<free.length;id++){if(id%128===0)yield;const p=point(id);free[id]=Number(upperWalkable(level,p.x,p.z,radius));}
  const rectangles=[...level.voids.map(r=>({...r,x0:r.x0-.07,x1:r.x1+.07,z0:r.z0-.07,z1:r.z1+.07})),...level.rectangles,
    ...level.shell.walls.map(w=>w.axis==='x'?{x0:w.start-.12,x1:w.end+.12,z0:w.line-.12,z1:w.line+.12}:{x0:w.line-.12,x1:w.line+.12,z0:w.start-.12,z1:w.end+.12})]
    .map(r=>({x0:r.x0-radius,x1:r.x1+radius,z0:r.z0-radius,z1:r.z1+radius}));
  const grid={step,minX,minZ,width,height,point,free,rectangles};variants.set(radius,grid);
  yield* prepareGridSteps(grid,(a,b)=>upperClear(level,a,b,radius));return grid;
}
// Warm the navigation grid while architecture is loading, before live frames.
export function prepareUpperNavigation(level){gridFor(level,.56);}
export function prepareUpperNavigationAsync(level,yieldControl){return finishPreparationAsync(gridSteps(level,.56),yieldControl);}

export function upperClear(level,a,b,radius=.56,obstacles=[]){
  if(!upperWalkable(level,b.x,b.z,radius))return false;
  const {rectangles}=gridFor(level,radius);
  if(rectangles.some(r=>hitsRectangle(a,b,r)))return false;
  const dx=b.x-a.x,dz=b.z-a.z,length2=dx*dx+dz*dz;
  const blocked=(p,reach)=>{
    const t=length2?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/length2)):0;
    const x=a.x+dx*t-p.x,z=a.z+dz*t-p.z;return x*x+z*z<reach*reach;
  };
  for(const p of level.circles)if(blocked(p,p.radius+radius-1e-9))return false;
  for(const p of obstacles)if(blocked(p,(p.radius??.56)+.045+radius-1e-9))return false;
  return true;
}

export function upperRoute(level,start,goal,obstacles=[]){
  const radius=start.radius??.56,grid=gridFor(level,radius),{width,height,step,minX,minZ,point,free}=grid;
  const clear=(a,b)=>upperClear(level,a,b,radius,obstacles);
  if(!upperWalkable(level,goal.x,goal.z,radius)||obstacles.some(p=>distance(goal,p)<radius+(p.radius??.56)+.045))return[];
  if(clear(start,goal))return[{...goal}];
  const blocked=new Uint8Array(free.length);
  for(const p of obstacles){
    const reach=radius+(p.radius??.56)+.045,n=Math.ceil(reach/step),cx=Math.round((p.x-minX)/step),cz=Math.round((p.z-minZ)/step);
    for(let dx=-n;dx<=n;dx++)for(let dz=-n;dz<=n;dz++){const x=cx+dx,z=cz+dz;if(x<0||x>=width||z<0||z>=height)continue;const id=z*width+x;if(distance(point(id),p)<reach)blocked[id]=1;}
  }
  function cell(p){
    const x=Math.round((p.x-minX)/step),z=Math.round((p.z-minZ)/step),choices=[];
    for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){const xx=x+dx,zz=z+dz,id=zz*width+xx;if(xx>=0&&xx<width&&zz>=0&&zz<height&&free[id]&&!blocked[id])choices.push(id);}
    return choices.sort((a,b)=>distance(p,point(a))-distance(p,point(b))).find(id=>clear(p,point(id)))??-1;
  }
  const first=cell(start),last=cell(goal);if(first<0||last<0)return[];
  const ids=searchGrid(grid,first,last,blocked,obstacles.length?Math.min(free.length,9000):free.length);
  if(!ids.length)return [];
  const raw=ids.map(point);raw.push({...goal});
  const result=[];let anchor=start,index=0;
  while(index<raw.length){let chosen=index,lo=index+1,hi=raw.length-1;while(lo<=hi){const middle=(lo+hi)>>1;if(clear(anchor,raw[middle])){chosen=middle;lo=middle+1;}else hi=middle-1;}result.push(raw[chosen]);anchor=raw[chosen];index=chosen+1;}
  return result;
}
