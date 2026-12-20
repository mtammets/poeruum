import {route,clearPath,walkable} from './mall-layout.js';
import {browsingStops,browsingWalkable,smooth} from './mall-leisure.js';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const seedFor=text=>{let n=2166136261;for(const c of String(text))n=Math.imul(n^c.charCodeAt(0),16777619);n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return(n^(n>>>16))>>>0;};
export function browseRandom(a){
  let n=a.browseRandomState??seedFor(a.id??a.seed);n=(n+0x6d2b79f5)>>>0;a.browseRandomState=n;
  let t=Math.imul(n^(n>>>15),1|n);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296;
}
export function initBrowsing(a,time){
  if(a.browseProfile)return;
  const random=()=>browseRandom(a);
  a.browseProfile={curiosity:random(),patience:.65+random()*.9,side:random()<.5?-1:1};
  a.browseProfile.orientOnArrival=seedFor(a.id+':arrival')%5===0;
  // Distinct personal paces keep even a small crowd varied. The small jitter
  // is chosen once, so people do not change tempo with each destination.
  const paceGroup=(a.seed??seedFor(a.id))%5;
  a.walkSpeed=(paceGroup===0?1.05:paceGroup<=2?1.4:1.9)+random()*.25;
  a.recentWindows=[];a.browseHistory=[];
  a.visitedStops??={};a.visitedZones??={};
  a.nextRestAt=time+55+random()*55;a.nextDeviceAt=time+35+random()*45;a.nextCafeAt=time+90+random()*90;
}
function commonSegment(layout,a,b){
  if(!clearPath(layout,a,b))return false;
  const n=Math.max(1,Math.ceil(distance(a,b)/.35));
  for(let i=1;i<=n;i++)if(!browsingWalkable(layout,a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n))return false;
  return true;
}
export function browsingRoute(layout,a,goal,base=null,personalize=true){
  base??=route(layout,a,goal,[],a.inside?walkable:browsingWalkable);
  if(!base.length)return [];
  // Returning from a real shop visit may cross that shop's threshold once.
  // After reaching the aisle, every remaining step stays in public space.
  let from=a,exiting=a.inside;
  for(const to of base){
    if(!clearPath(layout,from,to))return [];
    const n=Math.max(1,Math.ceil(distance(from,to)/.35));
    for(let i=1;i<=n;i++){
      const x=from.x+(to.x-from.x)*i/n,z=from.z+(to.z-from.z)*i/n;
      if(browsingWalkable(layout,x,z))exiting=null;
      else if(!exiting||!browsingWalkable(layout,x,z,.56,exiting))return [];
    }
    from=to;
  }
  const path=[];from=a;let varied=0;
  for(const to of base){
    const length=distance(from,to);
    if(personalize&&length>5&&varied<2){
      const dx=(to.x-from.x)/length,dz=(to.z-from.z)/length,side=browseRandom(a)<.7?1:-1,offset=side*(.4+browseRandom(a)*1.1);
      const p={x:from.x+dx*length*.32+dz*offset,z:from.z+dz*length*.32-dx*offset};
      const q={x:from.x+dx*length*.72+dz*offset,z:from.z+dz*length*.72-dx*offset};
      if(commonSegment(layout,from,p)&&commonSegment(layout,p,q)&&commonSegment(layout,q,to)){path.push(p,q);varied++;}
    }
    path.push(to);from=to;
  }
  return path;
}
export function chooseBrowsingStop(layout,a,actors,time){
  initBrowsing(a,time);
  const others=actors.filter(b=>b!==a&&(b.floorHeight??0)<1),groups=new Map(),interests=new Map();
  for(const stop of browsingStops(layout)){
    const dx=a.x-stop.x,dz=a.z-stop.z,d2=dx*dx+dz*dz;if(d2<2.6**2)continue;
    const tangent=stop.tangent||{x:1,z:0},jitter=(browseRandom(a)-.5)*.8;
    let p={...stop,x:stop.x+tangent.x*jitter,z:stop.z+tangent.z*jitter};
    if(!browsingWalkable(layout,p.x,p.z))p={...stop};
    // Test occupancy and crowding together. A busy house used to allocate a
    // filtered array and calculate two square roots per visitor per window.
    let occupied=false,crowd=0;
    for(const b of others){
      const dx=p.x-b.x,dz=p.z-b.z,near=dx*dx+dz*dz;
      const gx=b.goal?p.x-b.goal.x:Infinity,gz=b.goal?p.z-b.goal.z:Infinity;
      if(near<1.65**2||gx*gx+gz*gz<1.65**2){occupied=true;break;}
      if(near<25||b.goal?.storeId&&b.goal.storeId===p.storeId)crowd++;
    }
    if(occupied)continue;
    const key=p.storeId||p.id,recent=a.recentWindows.includes(key),same=key===a.recentWindows.at(-1);
    if(same)continue;
    if(!interests.has(key))interests.set(key,.65+(seedFor(a.id+':'+key)/4294967296)*1.1);
    const interest=interests.get(key),d=Math.sqrt(d2);
    const type=p.kind==='window'?2.8:p.kind==='orient'?.8:.45;
    const proximity=.12+Math.exp(-d/(10+a.browseProfile.curiosity*15));
    const weight=type*interest*proximity*(recent?.12:1)*(a.visitedZones[p.zone]?1:1.55)*(p.zone===a.lastZone?1.25:1)/(1+crowd*1.7);
    const item={goal:p,weight};if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);
  }
  // Choose a storefront, then a free viewing place. A long facade must not
  // attract a whole crowd just because it has more possible standing points.
  const ranked=[...groups.values()].map(items=>({items,rank:-Math.log(Math.max(1e-8,browseRandom(a)))/(items.reduce((s,p)=>s+p.weight,0)/items.length)})).sort((a,b)=>a.rank-b.rank);
  for(const {items} of ranked.slice(0,10)){
    items.sort((p,q)=>distance(a,p.goal)-distance(a,q.goal));
    const start=Math.floor(browseRandom(a)*Math.min(items.length,3));
    for(const {goal} of [...items.slice(start),...items.slice(0,start)].slice(0,3)){
      const path=browsingRoute(layout,a,goal);if(!path.length)continue;
      a.recentWindows.push(goal.storeId||goal.id);if(a.recentWindows.length>4)a.recentWindows.shift();
      a.visitedStops[goal.id]=(a.visitedStops[goal.id]||0)+1;a.visitedZones[goal.zone]=(a.visitedZones[goal.zone]||0)+1;a.lastZone=goal.zone;
      a.browsePace=.88+browseRandom(a)*.2;
      a.browseHistory.push({at:time,id:goal.id,storeId:goal.storeId||null,zone:goal.zone,x:goal.x,z:goal.z});if(a.browseHistory.length>24)a.browseHistory.shift();
      return{goal,path};
    }
  }
  return null;
}
export function beginBrowsingPause(a,time){
  initBrowsing(a,time);const random=()=>browseRandom(a),window=a.goal?.kind==='window',roll=random();
  const mode=!window?'orient':roll<.22?'glance':roll<.48?'consider':'window';
  const duration=(mode==='glance'?.9+random()*1.7:mode==='orient'?1+random()*2.2:mode==='consider'?5+random()*6:3+random()*9)*a.browseProfile.patience;
  a.browseAttention={mode,started:time,duration,side:random()<.5?-1:1,scan:.1+random()*.18};a.waitUntil=time+duration;
  const last=a.browseHistory.at(-1);if(last)Object.assign(last,{mode,duration});
}
export function foyerPoint(layout,a,actors){
  initBrowsing(a,0);const points=[],preferred=a.intent.storeId?Math.sign(layout.shops.find(s=>s.id===a.intent.storeId)?.x||a.browseProfile.side):a.browseProfile.side;
  for(let i=0;i<16;i++){const side=i<8?preferred:-preferred;points.push({x:side*(4+browseRandom(a)*2.5),z:4.4+browseRandom(a)*2,kind:'orient',look:{x:layout.garden.x,z:layout.garden.z}});}
  // An optional pause must never fall back to an occupied place or the doorway.
  return points.find(p=>browsingWalkable(layout,p.x,p.z,a.radius)&&!layout.cafe?.escalators.some(e=>distance(p,e.lower)<1.8)&&!actors.some(b=>b!==a&&(b.floorHeight??0)<1&&(distance(p,b)<1.65||b.goal&&distance(p,b.goal)<1.65)))||null;
}
export function beginArrivalPause(a,time){
  const duration=.8+browseRandom(a)*1.2;
  a.browseAttention={mode:'orient',started:time,duration,side:a.browseProfile.side,scan:.28};
  a.waitUntil=time+duration;
}
export function browsingGaze(a,time){
  if(a.intent?.storeId||a.intent?.support||a.sit||a.cafeVisit||a.upperVisit)return null;
  if(['looking','foyer'].includes(a.phase)&&a.lookAt&&a.goal){
    const near=clamp((4.5-distance(a,a.goal))/3,0,1),angle=Math.atan2(a.lookAt.x-a.x,a.lookAt.z-a.z)-a.angle;
    const scan=Math.sin(time*.65+a.seed)*(.1+(a.browseProfile?.curiosity??.5)*.1);
    return{yaw:clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-.5,.5)*near+scan*(1-near),pitch:0,think:0};
  }
  if(!['browsing','welcome'].includes(a.phase)||!a.browseAttention)return null;
  const b=a.browseAttention,age=time-b.started,envelope=smooth(age/.8)*(1-smooth((age-b.duration+.8)/.8));
  return{yaw:Math.sin(age*.55)*b.scan*b.side*envelope,pitch:b.mode==='consider'?.09*envelope:0,think:b.mode==='consider'?envelope:0};
}
