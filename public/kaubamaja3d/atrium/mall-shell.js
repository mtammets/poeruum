import {rectangleIndex} from './mall-spatial.js';
import {cafeAtriumBounds} from './mall-cafe-atrium.js';
// The outside edge of the occupied floor plan, including the shops. Rectangles
// share edges, so a new wing opens the connecting wall instead of overlapping it.
const rounded=n=>Math.round(n*1e6)/1e6;
export function shopFootprint(shop){
  if(shop.corner)return shop.corner.rectangles.map(r=>({...r}));
  const points=[[-3.18,-shop.depth],[3.18,-shop.depth],[-3.18,0],[3.18,0]].map(([x,z])=>({x:rounded(shop.x+Math.cos(shop.angle)*x+Math.sin(shop.angle)*z),z:rounded(shop.z-Math.sin(shop.angle)*x+Math.cos(shop.angle)*z)}));
  return[{x0:Math.min(...points.map(p=>p.x)),x1:Math.max(...points.map(p=>p.x)),z0:Math.min(...points.map(p=>p.z)),z1:Math.max(...points.map(p=>p.z))}];
}
export function buildingShell(layout,{upper=false}={}){
  const rectangles=[{x0:-12.5,x1:12.5,z0:-10,z1:layout.entrance.z}];
  const rooms=layout.shops.flatMap(s=>shopFootprint(s).map(r=>({...r,id:s.id})));
  if(layout.info)rooms.push({...layout.info.bounds,id:layout.info.id});
  rectangles.push(...rooms);
  if(layout.corner)rectangles.push({...layout.corner.foyer});
  if(upper&&layout.cafe){
    // Continuous galleries above the shop roofs, including the gaps between
    // individual boutiques. Their atrium edge is behind the ground facades.
    rectangles.push(cafeAtriumBounds(layout.cafe),{x0:-18.2,x1:-12.5,z0:-19.4,z1:layout.entrance.z},
      {x0:12.5,x1:18.2,z0:-19.4,z1:layout.entrance.z},
      {x0:-18.2,x1:18.2,z0:-19.4,z1:-10});
    if(layout.corner)rectangles.push(...layout.corner.upperAdditions);
    for(const wing of layout.wings){
      const depth=Math.max(5.3,...layout.shops.filter(s=>s.wing===wing.id).map(s=>s.depth+.2)),across=5+depth;
      if(wing.id==='north')rectangles.push({x0:-across,x1:across,z0:-wing.end,z1:-15.2});
      else if(wing.id==='east')rectangles.push({x0:12.5,x1:wing.end,z0:-across,z1:across});
      else rectangles.push({x0:-wing.end,x1:-12.5,z0:-across,z1:across});
    }
  }
  for(const f of layout.floors)if(f.kind!=='atrium'){
    // Wing cross-sections align exactly with the shop fronts at +/- 5 metres.
    const north=f.x===0,w=f.kind==='wing'&&north?10:f.w,d=f.kind==='wing'&&!north?10:f.d;
    rectangles.push({x0:rounded(f.x-w/2),x1:rounded(f.x+w/2),z0:rounded(f.z-d/2),z1:rounded(f.z+d/2)});
  }
  const xs=[...new Set(rectangles.flatMap(r=>[r.x0,r.x1]))].sort((a,b)=>a-b),zs=[...new Set(rectangles.flatMap(r=>[r.z0,r.z1]))].sort((a,b)=>a-b);
  const occupied=(x,z)=>rectangles.some(r=>x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1);
  const grid=Array.from({length:xs.length-1},(_,x)=>Array.from({length:zs.length-1},(_,z)=>occupied((xs[x]+xs[x+1])/2,(zs[z]+zs[z+1])/2)));
  const spans=[];
  function edge(axis,line,start,end,nx,nz){
    const mid=(start+end)/2,x=axis==='x'?mid:line,z=axis==='x'?line:mid;
    const room=rooms.find(r=>x>=r.x0&&x<=r.x1&&z>=r.z0&&z<=r.z1&&(axis==='x'?(z===r.z0||z===r.z1):(x===r.x0||x===r.x1)));
    spans.push({axis,line,start,end,nx,nz,shopId:room?.id||null});
  }
  for(let x=0;x<xs.length-1;x++)for(let z=0;z<zs.length-1;z++)if(grid[x][z]){
    if(!grid[x-1]?.[z])edge('z',xs[x],zs[z],zs[z+1],1,0);
    if(!grid[x+1]?.[z])edge('z',xs[x+1],zs[z],zs[z+1],-1,0);
    if(!grid[x]?.[z-1])edge('x',zs[z],xs[x],xs[x+1],0,1);
    if(!grid[x]?.[z+1])edge('x',zs[z+1],xs[x],xs[x+1],0,-1);
  }
  spans.sort((a,b)=>a.axis.localeCompare(b.axis)||a.line-b.line||a.start-b.start);
  const merged=[];
  for(const s of spans){const p=merged.at(-1);if(p&&p.axis===s.axis&&p.line===s.line&&p.end===s.start&&p.nx===s.nx&&p.nz===s.nz&&p.shopId===s.shopId)p.end=s.end;else merged.push({...s});}
  const walls=[];
  for(const s of merged){
    if(!upper&&s.axis==='x'&&s.line===layout.entrance.z){
      if(s.start< -2.15)walls.push({...s,end:Math.min(-2.15,s.end)});
      if(s.end>2.15)walls.push({...s,start:Math.max(2.15,s.start)});
    }else walls.push(s);
  }
  return{rectangles,walls};
}
const wallIndices=new WeakMap();
export function touchesShell(walls,x,z,radius){
  if(radius<=1){
    let cached=wallIndices.get(walls);
    if(!cached||cached.length!==walls.length){
      const query=rectangleIndex(walls,w=>[w.axis==='x'?{x0:w.start,x1:w.end,z0:w.line,z1:w.line}:{x0:w.line,x1:w.line,z0:w.start,z1:w.end}],1.12);
      cached={query,length:walls.length};wallIndices.set(walls,cached);
    }
    walls=cached.query(x,z);
  }
  const reach=radius+.12;
  return walls.some(s=>{
    const along=s.axis==='x'?x:z,across=s.axis==='x'?z:x;
    if(Math.abs(across-s.line)>=reach||along<s.start-reach||along>s.end+reach)return false;
    return Math.hypot(across-s.line,Math.max(s.start-along,0,along-s.end))<reach;
  });
}
