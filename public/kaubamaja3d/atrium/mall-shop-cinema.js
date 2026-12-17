import {toWorld,toLocal,walkable} from './mall-layout.js';

const coverage=new WeakMap();
const point=(shop,[x,y,z])=>{const p=toWorld(shop,x,z);return[p.x,y,p.z];};
const world=(shop,spec)=>({...spec,...Object.fromEntries(['eye','to','via','aim','endAim'].filter(k=>spec[k]).map(k=>[k,point(shop,spec[k])]))});

function clearRide(layout,{eye,to=eye,via}){
  for(let i=0;i<=24;i++){
    const t=i/24,p=eye.map((v,k)=>via?(1-t)**2*v+2*(1-t)*t*via[k]+t*t*to[k]:v+(to[k]-v)*t);
    if(!walkable(layout,p[0],p[2],.18))return false;
  }
  return true;
}

function frontage(layout,shop,index){
  const centre=toLocal(shop,0,0),side=Math.abs(centre.x)>shop.width*2?Math.sign(centre.x):index%2?1:-1;
  const kind=['track','dolly','crane'][index%3];
  // Start with a generous lens distance. Narrow or obstructed aisles get a
  // nearer station, checked against the actual shop walls, pillars and stairs.
  for(const distance of[5.8,4.7,3.5,2.5])for(const direction of[side,-side]){
    const path=kind==='dolly'
      ?{eye:[direction*.9,2.25,distance+1.5],to:[direction*.5,2.25,distance]}
      :kind==='crane'
        ?{eye:[direction*1.35,1.8,distance+.3],to:[direction*.7,3.15,distance]}
        :{eye:[-direction*1.15,2.3,distance],to:[direction*.75,2.3,distance]};
    const shot=world(shop,{...path,aim:[0,2.7,-.15],kind,duration:7,
      fov:Math.max(46,Math.min(80,2*Math.atan(Math.max(3,shop.width/3.2)/distance)*180/Math.PI))});
    if(clearRide(layout,shot))return shot;
  }
  return null;
}

function room(shop,index){
  if(shop.corner)return{eye:[-5.8,2.2,-12.8],to:[-7.5,2.5,-13.1],
    aim:[-14.4,2.1,-13.3],endAim:[-15.1,2.15,-12.7],kind:'reveal',duration:8,fov:57};
  const side=index%2?1:-1,back=-shop.depth+.35,near=Math.max(-shop.depth+.9,-2.1);
  // Reverse coverage opens the mall beyond the glazing. Small catalogues
  // must not turn every interior into another ride toward a single rear frame.
  if(index%6===3||index%6===4)return world(shop,{
    eye:[side*1.85,2.15,-shop.depth+1.15],to:[side*.2,2.5,-shop.depth+1.4],
    aim:[0,2.5,1.5],kind:'reveal',duration:7,fov:62});
  const paths=[
    {eye:[side*1.9,2.35,-.85],via:[side*1.5,2.5,-1.35],to:[side*.2,2.65,-1.2],kind:'arc',fov:54},
    {eye:[side*1.8,2.35,-.65],to:[side*1.35,2.35,near],kind:'dolly',fov:60},
    {eye:[-side*.95,2.1,-1.2],to:[side*.95,2.1,-1.2],kind:'track',fov:55},
  ];
  return world(shop,{...paths[index%3],aim:[0,2.25,Math.max(back,-7)],duration:7});
}

// Every open tenant gets a short chapter. Vacant rooms keep their place in
// the architecture, but are never presented as a shop to visit.
export function shopCinemaChapters(layout){
  if(coverage.has(layout))return coverage.get(layout);
  const shops=layout.shops.filter(s=>s.status==='open').toSorted((a,b)=>
    Math.hypot(a.x,a.z-layout.entrance.z)-Math.hypot(b.x,b.z-layout.entrance.z)||a.slot-b.slot);
  const chapters=shops.map((shop,index)=>{
    const outside=frontage(layout,shop,index),inside=room(shop,index);
    const shots=[];
    if(outside)shots.push({...outside,id:'shop:'+shop.id+':front',storeId:shop.id});
    shots.push({...inside,id:'shop:'+shop.id+':room',storeId:shop.id,interior:true});
    return shots;
  });
  coverage.set(layout,chapters);return chapters;
}

// Preserve the existing architectural edit and its ending. Shop chapters
// enter early and are spaced through the film instead of forming a long tail.
export function interleaveShopChapters(shots,chapters){
  if(!chapters.length)return shots;
  const after=new Map(),first=3,last=shots.length-3;
  chapters.forEach((chapter,i)=>{
    const index=Math.min(last,first+Math.floor(i*(last-first+1)/chapters.length));
    if(!after.has(index))after.set(index,[]);after.get(index).push(...chapter);
  });
  return shots.flatMap((shot,i)=>[shot,...(after.get(i)||[])]);
}
