import {rectangleIndex} from './mall-spatial.js';
import {prepareGrid,searchGrid} from './mall-navigation.js';
import {buildingShell,touchesShell} from './mall-shell.js';
import {totemPlacements,touchesTotem} from './totem-data.js';
import {makeCafeLayout,blocksCafeGround,clearCafeGround,connectCafeCirculation} from './mall-cafe-layout.js';
import {makeLiftLayout,blocksLift} from './mall-lift-layout.js';
import {makeUpperLayout,upperWalkable,upperRoute} from './mall-upper-layout.js';
import {cornerRole,configureCornerShop,cornerGallery,cornerDevelopment,cornerContains,cornerWalkable,inRectangle,blocksBoutiqueThreshold} from './mall-corner-layout.js';
import {configureArgentum,makeInfoDesk,blocksInfoDesk} from './mall-info-layout.js';
export const SHOP_WIDTH=6.6,SHOP_FRONT=0,ENTRANCE_Z=10.6;
export const toWorld=(s,x,z)=>({x:s.x+Math.cos(s.angle)*x+Math.sin(s.angle)*z,z:s.z-Math.sin(s.angle)*x+Math.cos(s.angle)*z});
export const toLocal=(s,x,z)=>({x:Math.cos(s.angle)*(x-s.x)-Math.sin(s.angle)*(z-s.z),z:Math.sin(s.angle)*(x-s.x)+Math.cos(s.angle)*(z-s.z)});
export function galleryFor(shop){
  const products=shop.products||[],rear=Math.min(products.length,6),frames=[],rows=products.length>54?4:products.length>30?3:2;
  const columns=Math.ceil(Math.max(0,products.length-rear)/(rows*2));
  // Catalogue growth changes the display density, never the fixed room walls.
  const spacing=columns>1?Math.min(1.95,(shop.depth-2.85)/(columns-1)):1.95;
  for(let i=0;i<products.length;i++){
    let x,y,z,rotation;
    if(i<rear){const columns=Math.min(rear,3);x=((i%3)-(columns-1)/2)*1.85;y=rear>3?1.55+Math.floor(i/3)*1.95:2.45;z=-shop.depth+.16;rotation=0;}
    else{const j=i-rear,side=j%2?1:-1,column=Math.floor(j/(2*rows)),row=Math.floor(j/2)%rows;x=side*2.99;y=rows===2?1.55+row*1.95:1.05+row*(3.3/(rows-1));z=-2.05-column*spacing;rotation=-side*Math.PI/2;}
    const normal={x:Math.sin(rotation),z:Math.cos(rotation)},spot=toWorld(shop,x+normal.x*1.4,z+normal.z*1.4);
    frames.push({product:products[i],...toWorld(shop,x,z),localX:x,localZ:z,y,rotation:rotation+shop.angle,localRotation:rotation,width:i<rear?1.55:Math.min(1.55,spacing*.85),height:i<rear||rows===2?1.65:rows===3?1.25:.85,spot:{...spot,angle:rotation+shop.angle+Math.PI}});
  }return frames;
}
function placement(slot,starts={north:24.5,east:28.8,west:28.8}){
  const initial=[[-6,-10,0],[6,-10,0],[-12.5,-5.5,Math.PI/2],[12.5,-5.5,-Math.PI/2],[-12.5,5.5,Math.PI/2],[12.5,5.5,-Math.PI/2]];
  if(slot<6){const [x,z,angle]=initial[slot];return{x,z,angle,wing:'atrium'};}
  const index=slot-6,branch=Math.floor(index/2)%3,level=Math.floor(index/6),side=index%2?1:-1;
  if(branch===0)return{x:side*5,z:-starts.north-level*10.2,angle:-side*Math.PI/2,wing:'north'};
  const wing=branch===1?'east':'west';
  return{x:(branch===1?1:-1)*(starts[wing]+level*10.2),z:side*5,angle:side<0?0:Math.PI,wing};
}
export function makeLayout(stores,previous=[],building=null){
  const rooms=new Map((building?.rooms||[]).map(r=>[r.id,r]));
  const old=new Map(previous.map(s=>[s.id,s]));let next=previous.reduce((max,s)=>Math.max(max,s.slot+1),0);
  const shops=stores.map((s,i)=>({...s,slot:rooms.get(s.roomId)?.slot??old.get(s.id)?.slot??(previous.length?next++:i)}));
  for(const s of shops){s.width=SHOP_WIDTH;
    const count=Math.max(s.product_count||0,s.products?.length||0),rows=count>54?4:count>30?3:2,columns=Math.ceil(Math.max(0,Math.min(80,count)-6)/(rows*2));
    s.depth=rooms.get(s.roomId)?.depth??Math.max(5.1+Math.min(count,6)*.08,2.7+columns*1.95,old.get(s.id)?.depth||0);
  }
  const starts={north:24.5,east:28.8,west:28.8};
  for(const s of shops.filter(s=>s.slot>=2&&s.slot<6&&!cornerRole(s))){
    const side=s.slot%2?'east':'west';starts[side]=Math.max(starts[side],12.5+s.depth+3.85);
  }
  for(const s of shops){Object.assign(s,placement(s.slot,starts));
    configureCornerShop(s);
    configureArgentum(s);
    const room=rooms.get(s.roomId);if(room)for(const key of['x','z','angle','width','depth','wing'])s[key]=room[key];
    s.door={x:s.x,z:s.z};s.inside=toWorld(s,0,-s.depth/2);s.gallery=s.corner?cornerGallery(s):galleryFor(s);
  }
  const floors=[{x:0,z:0,w:25.8,d:21.2,kind:'atrium'}],wings=[];
  const corner=cornerDevelopment(shops);
  const info=makeInfoDesk(shops);if(info)floors.push(info.floor,info.approach);
  if(corner)floors.push({x:19.4,z:-5.175,w:15.6,d:14.45,kind:'foyer'});
  for(const direction of['north','east','west']){
    const members=shops.filter(s=>s.wing===direction);if(!members.length)continue;
    const end=Math.max(...members.map(s=>direction==='north'?-s.z:Math.abs(s.x)))+6.8;
    const begin=starts[direction]-5;
    if(direction==='north'){floors.push({x:0,z:-(end+9)/2,w:4.7,d:end-9,kind:'connector'},{x:0,z:-(end+begin)/2,w:10.4,d:end-begin,kind:'wing'});wings.push({id:direction,x:0,z:-(end+begin)/2,end,begin,first:starts[direction]});}
    else{const side=direction==='east'?1:-1;floors.push({x:side*(end+11)/2,z:0,w:end-11,d:4.1,kind:'connector'},{x:side*(end+begin)/2,z:0,w:end-begin,d:10.4,kind:'wing'});wings.push({id:direction,x:side*(end+begin)/2,z:0,end,begin,first:starts[direction]});}
  }
  const corners=shops.flatMap(s=>s.corner?s.corner.rectangles.flatMap(r=>[{x:r.x0,z:r.z0},{x:r.x1,z:r.z1}]):[toWorld(s,-3.5,-s.depth-.5),toWorld(s,3.5,-s.depth-.5),toWorld(s,-3.5,.5),toWorld(s,3.5,.5)]);
  corners.push(...floors.flatMap(f=>[{x:f.x-f.w/2,z:f.z-f.d/2},{x:f.x+f.w/2,z:f.z+f.d/2}]));
  const layout={shops,floors,wings,left:Math.min(-14,...corners.map(p=>p.x))-1,right:Math.max(14,...corners.map(p=>p.x))+1,back:Math.min(-17,...corners.map(p=>p.z))-1,front:Math.max(19,...corners.map(p=>p.z))+1,
    entrance:{x:0,z:ENTRANCE_Z},spawn:{x:-.68,z:36},exit:{x:.68,z:36},
    approach:{x0:-3.2,x1:3.2,z0:24,z1:38},garden:{x:0,z:-1.3,rx:3.35,rz:1.95}};
  layout.corner=corner;layout.info=info;layout.totems=totemPlacements(layout.entrance);
  // The relocated east shops leave an open passage beside the escalators.
  // Its former storefront beam and two posts no longer belong in that aisle.
  layout.arcades=[-1,1].map(side=>{
    const open=side===1&&!!corner;
    return{side,x:side*12.55,z0:open?1.64:-10.75,z1:10.75,posts:open?[1.85,9.35]:[-9.35,-1.85,1.85,9.35]};
  });
  if(corner){const east=layout.totems.find(t=>t.x>10&&t.z<0);if(east)Object.assign(east,{x:26.55,z:-8.8});}
  layout.cafe=makeCafeLayout();layout.lift=makeLiftLayout(layout);layout.shell=buildingShell(layout);layout.upper=makeUpperLayout(layout);
  connectCafeCirculation(layout.cafe,{walkable:(x,z,r)=>upperWalkable(layout.upper,x,z,r),route:(a,b,obstacles)=>upperRoute(layout.upper,a,b,obstacles)});
  return layout;
}
const shopIndices=new WeakMap();
export function nearbyShops(layout,x,z,radius=.56){
  if(radius>1)return layout.shops;
  if(!shopIndices.has(layout))shopIndices.set(layout,rectangleIndex(layout.shops,s=>{
    if(s.corner)return s.corner.rectangles;
    const corners=[toWorld(s,-3.5,-s.depth-.4),toWorld(s,3.5,-s.depth-.4),toWorld(s,-3.5,.45),toWorld(s,3.5,.45)];
    return[{x0:Math.min(...corners.map(p=>p.x)),x1:Math.max(...corners.map(p=>p.x)),z0:Math.min(...corners.map(p=>p.z)),z1:Math.max(...corners.map(p=>p.z))}];
  },1.12));
  return shopIndices.get(layout)(x,z);
}
export function walkable(layout,x,z,r=.56){
  if(x<layout.left+r||x>layout.right-r||z<layout.back+r||z>Math.max(layout.front,layout.approach.z1)-r)return false;
  if(layout.cafe&&blocksCafeGround(layout.cafe,x,z,r)||blocksLift(layout.lift,x,z,r))return false;
  if(blocksInfoDesk(layout.info,x,z,r))return false;
  if(touchesShell(layout.shell.walls,x,z,r))return false;
  if(layout.totems.some(t=>touchesTotem(t,x,z,r)))return false;
  if(z>9.85&&Math.abs(x)<2.4)return Math.abs(x)<2.05-r;
  for(const shop of nearbyShops(layout,x,z,r)){const p=toLocal(shop,x,z);
    if(shop.corner){
      if(cornerContains(shop,x,z))return cornerWalkable(shop,x,z,r);
      if(shop.corner.rectangles.some(rect=>inRectangle(rect,x,z,r+.12))){
        const distance=w=>Math.hypot(w.axis==='x'?z-w.line:x-w.line,Math.max(w.start-(w.axis==='x'?x:z),0,(w.axis==='x'?x:z)-w.end));
        if(shop.corner.walls.some(w=>distance(w)<r+.12))return false;
      }
      continue;
    }
    if(Math.abs(p.x)<3.5&&p.z<.45&&p.z>-shop.depth-.4){
      if(Math.abs(p.x)>3.1-r||p.z< -shop.depth+.2+r)return false;
      if(p.z>-.65)return Math.abs(p.x)<1.22-r;
      if(shop.status==='construction'){
        if(Math.abs(p.x+.65)<1.1+r&&Math.abs(p.z+3)<.43+r)return false;
        if(Math.abs(p.x+1.85)<.8+r&&Math.abs(p.z+3.2)<.45+r)return false;
        if(Math.abs(p.x-2.275)<.36+r&&Math.abs(p.z+2.6)<.09+r)return false;
      }return true;
    }
  }
  if(!layout.floors.some(f=>Math.abs(x-f.x)<f.w/2-r&&Math.abs(z-f.z)<f.d/2-r))return false;
  for(const arcade of layout.arcades)for(const pz of arcade.posts)if(Math.hypot(x-arcade.x,z-pz)<.28+r)return false;
  const g=layout.garden;if(((x-g.x)/(g.rx+r))**2+((z-g.z)/(g.rz+r))**2<1)return false;
  // Seating is part of the central garden island, not scattered across paths.
  for(const px of[-8.5,8.5])if(Math.hypot(x-px,z-7.6)<.65+r)return false;
  return true;
}
// Navigation samples the real walls/furniture and can route around other people.
// A cached grid and a binary heap keep replanning inexpensive on the Pi.
const grids=new WeakMap();
function gridFor(layout,radius,allowed=walkable){
  let variants=grids.get(layout);if(!variants){variants=new Map();grids.set(layout,variants);}
  if(!variants.has(allowed))variants.set(allowed,new Map());const radii=variants.get(allowed);
  if(radii.has(radius))return radii.get(radius);
  const step=.3,minX=layout.left,minZ=layout.back,width=Math.ceil((layout.right-minX)/step)+1,height=Math.ceil((Math.max(layout.front,layout.approach.z1)-minZ)/step)+1;
  const free=new Uint8Array(width*height),point=id=>({x:minX+(id%width)*step,z:minZ+Math.floor(id/width)*step});
  for(let id=0;id<free.length;id++){const p=point(id);free[id]=Number(allowed(layout,p.x,p.z,radius));}
  const grid=prepareGrid({step,minX,minZ,width,height,free,point});radii.set(radius,grid);return grid;
}
export function prepareNavigation(layout,allowed=walkable,radii=[.56,.64]){for(const radius of radii)gridFor(layout,radius,allowed);}
export function clearPath(layout,start,end,radius=.56,obstacles=[],allowed=walkable){
  if(layout.cafe&&!clearCafeGround(layout.cafe,start,end,radius))return false;
  if(layout.corner&&blocksBoutiqueThreshold(layout,start,end,radius))return false;
  const distance=Math.hypot(end.x-start.x,end.z-start.z),steps=Math.max(1,Math.ceil(distance/.12));
  for(let k=1;k<=steps;k++){const x=start.x+(end.x-start.x)*k/steps,z=start.z+(end.z-start.z)*k/steps;
    if(!allowed(layout,x,z,radius)||obstacles.some(b=>Math.hypot(x-b.x,z-b.z)<radius+(b.radius??.56)+.044))return false;
  }return true;
}
export function route(layout,start,goal,obstacles=[],allowed=walkable){
  const radius=start.radius??.56,grid=gridFor(layout,radius,allowed),{step,minX,minZ,width,height,free,point}=grid,blocked=new Uint8Array(free.length);
  for(const other of obstacles){
    const reach=radius+(other.radius??.56)+.044,ix=Math.round((other.x-minX)/step),iz=Math.round((other.z-minZ)/step),cells=Math.ceil(reach/step);
    for(let dz=-cells;dz<=cells;dz++)for(let dx=-cells;dx<=cells;dx++){
      const x=ix+dx,z=iz+dz;if(x<0||x>=width||z<0||z>=height)continue;
      const id=z*width+x,p=point(id);if(Math.hypot(p.x-other.x,p.z-other.z)<reach)blocked[id]=1;
    }
  }
  const available=id=>free[id]&&!blocked[id];
  function cell(p,isStart){
    const ix=Math.round((p.x-minX)/step),iz=Math.round((p.z-minZ)/step),candidates=[];
    for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){
      const x=ix+dx,z=iz+dz;if(x<0||x>=width||z<0||z>=height)continue;
      const id=z*width+x;if(available(id)){const q=point(id);candidates.push({id,q,d:Math.hypot(p.x-q.x,p.z-q.z)});}
    }
    candidates.sort((a,b)=>a.d-b.d);
    return candidates.find(c=>clearPath(layout,p,c.q,radius,obstacles,allowed))?.id??-1;
  }
  if(!allowed(layout,goal.x,goal.z,radius)||obstacles.some(b=>Math.hypot(goal.x-b.x,goal.z-b.z)<radius+(b.radius??.56)+.044))return[];
  if(clearPath(layout,start,goal,radius,obstacles,allowed))return[{...goal}];
  const a=cell(start,true),b=cell(goal,false);if(a<0||b<0)return[];
  // Moving people may close a corridor. Yield rather than search other wings.
  const ids=searchGrid(grid,a,b,blocked,obstacles.length?Math.min(free.length,2048):free.length);
  if(!ids.length)return [];
  const raw=ids.map(point);raw.push({...goal});
  const result=[];let anchor=start,index=0;
  while(index<raw.length){
    let last=index,lo=index+1,hi=raw.length-1;
    while(lo<=hi){const middle=(lo+hi)>>1;if(clearPath(layout,anchor,raw[middle],radius,obstacles,allowed)){last=middle;lo=middle+1;}else hi=middle-1;}
    result.push(raw[last]);anchor=raw[last];index=last+1;
  }
  return result;
}
