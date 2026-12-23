import {shopCinemaChapters,interleaveShopChapters} from './mall-shop-cinema.js';
import {cafeAtriumBounds} from './mall-cafe-atrium.js';

const clamp=t=>Math.max(0,Math.min(1,t));
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const curve=(points,t)=>points.length===3?lerp(lerp(points[0],points[1],t),lerp(points[1],points[2],t),t):lerp(points[0],points.at(-1),t);
const lengths=new WeakMap();
function pathParameter(points,progress){
  if(points.length!==3)return progress;
  let samples=lengths.get(points);
  if(!samples){
    samples=new Float64Array(65);let previous=points[0];
    for(let i=1;i<samples.length;i++){const p=curve(points,i/64);samples[i]=samples[i-1]+Math.hypot(...p.map((v,k)=>v-previous[k]));previous=p;}
    lengths.set(points,samples);
  }
  if(samples[64]<1e-8)return progress;
  const distance=progress*samples[64];let low=1,high=64;
  while(low<high){const middle=(low+high)>>1;if(samples[middle]<distance)low=middle+1;else high=middle;}
  return(low-1+(distance-samples[low-1])/Math.max(1e-8,samples[low]-samples[low-1]))/64;
}

// Positions are metres in the building, not offsets in a rendered photograph.
// Centre the edit within the ride, leaving at least 8% at either end. Travel
// timing is independent of the cut: a shorter establishing view can keep a
// measured camera speed. The unused tail covers cut latency in both directions.
export function cinemaPose(shot,seconds=0){
  const c=shot.cinema,travel=Math.max(shot.duration,c.travelDuration||shot.duration);
  const start=(1-.84*shot.duration/travel)/2,t=clamp(start+.84*Math.max(0,seconds)/travel),p=c.reverse?1-t:t;
  return{eye:curve(c.eyes,pathParameter(c.eyes,p)),aim:curve(c.aims,pathParameter(c.aims,p)),fov:shot.fov};
}

// The finite track has a little travel beyond the edit. Editors must leave
// before this endpoint, including when another director is preparing a scene.
export function cinemaEndTime(shot){
  return shot.duration/2+Math.max(shot.duration,shot.cinema.travelDuration||shot.duration)/1.68;
}

export function cinemaSources(shot){
  if(!shot.cinema)return[shot.sourceShot||shot];
  const c=shot.cinema,id=c.sourceId||shot.id,points=c.stationary?[.5]:[0,1];
  return points.map((t,i)=>{
    const eye=curve(c.eyes,t),aim=curve(c.aims,t);
    return{id:id+':plate:'+i,x:aim[0],height:aim[1],z:aim[2],offset:eye.map((v,k)=>v-aim[k]),
      fov:2*Math.atan(Math.tan(shot.fov*Math.PI/360)*(c.overscan||1.18))*180/Math.PI,
      perspective:true,space:shot.space,interior:shot.interior,storeId:shot.storeId,role:'cinema-source',motion:{zoom:1}};
  });
}

export function cinematicShot({id,eye,to=eye,via,aim,endAim=aim,kind='track',duration=9,travelDuration=duration,fov=58,space,interior,storeId,stationary=false,fitted=false,rare=false},aspect=16/9){
  const angle=fitted?fov:2*Math.atan(Math.tan(fov*Math.PI/360)*Math.max(1,Math.min(1.38,1.3/aspect)))*180/Math.PI;
  return{id:'scenery:'+id,x:aim[0],height:aim[1],z:aim[2],offset:eye.map((v,i)=>v-aim[i]),perspective:true,fov:angle,
    role:'scenery',space,interior,storeId,duration,rare,motion:{zoom:1},cinema:{kind,eyes:via?[eye,via,to]:[eye,to],aims:[aim,endAim],stationary,travelDuration}};
}

// A second pass reverses the rides and changes the order of the room chapters.
// Anchor photographs remain reusable; the exact last shot never opens a pass.
export function cinemaSequence(shots,pass=0){
  if(!pass)return shots;
  const shift=(pass*7)%shots.length,ordered=[...shots.slice(shift),...shots.slice(0,shift)];
  return ordered.map(shot=>shot.cinema?{...shot,id:shot.id+':pass:'+pass,cinema:{...shot.cinema,sourceId:shot.id,reverse:pass%2===1}}:shot);
}

export function cinematicTour(layout,aspect=16/9){
  const e=layout.entrance.z,g=layout.garden,c=cafeAtriumBounds(layout.cafe);
  const extent=Math.max(layout.right-layout.left,42),cx=(layout.left+layout.right)/2,cz=(layout.back+e)/2;
  const aerial=[cx-extent*.55,20+extent*.16,cz+extent*.95];
  const closeX=cx-extent*.38;
  const take=spec=>{
    // Authored durations remain the movement reference. Brisker rides keep
    // their smooth tracks; interiors get a little longer than shopfronts.
    const duration=spec.storeId?(spec.interior?4.5:4)
      :Math.min(5.5,Math.round(spec.duration*(spec.duration<=6?.5:.55)*2)/2);
    return cinematicShot({...spec,duration,travelDuration:Math.max(duration,spec.duration/1.6)},aspect);
  };
  const shots=[
    take({id:'building',kind:'aerial',eye:aerial,to:[aerial[0]+2.4,aerial[1]-1.8,aerial[2]-1.5],aim:[cx,3.8,cz],endAim:[cx,3.8,cz],fov:51,duration:11,space:'exterior'}),
    take({id:'atrium',kind:'crane',eye:[-8.6,7.8,7.8],to:[-7.8,10,6.8],aim:[0,3.8,-4.8],endAim:[0,4.4,-5.5],fov:63,duration:11}),
    take({id:'forecourt',kind:'track',eye:[-9,2.4,e+16],to:[-6.8,2.4,e+16],aim:[0,3.8,e],fov:47,duration:8,space:'exterior'}),
    take({id:'entrance',kind:'dolly',eye:[-2.5,1.9,e+17],to:[-2.2,1.9,e+14.8],aim:[0,3.1,e],fov:34,duration:8,space:'exterior'}),
    take({id:'tree',kind:'arc',eye:[g.x-6.5,2.2,g.z+7],via:[g.x-7.3,2.35,g.z+6.2],to:[g.x-7.7,2.5,g.z+5.4],aim:[g.x,3.3,g.z],fov:49,duration:8}),
    take({id:'tree-detail',kind:'detail',eye:[g.x-3.8,2.5,g.z+4.4],aim:[g.x,3.3,g.z],endAim:[g.x,4,g.z],fov:34,duration:5,stationary:true}),
    take({id:'drone-east-arc',kind:'aerial-orbit',eye:[layout.right+9,13.2,e+9],via:[layout.right+8.8,14,e+7.5],to:[layout.right+8.2,14.8,e+6],aim:[layout.right-7.5,6.6,e-4],endAim:[layout.right-8,6.7,e-4.5],fov:58,duration:8,space:'exterior'}),
    take({id:'escalators',kind:'crane',eye:[-1,2.5,6.5],to:[.2,4.2,5.8],aim:[7.1,3.1,-2],endAim:[7.1,4.1,-3],fov:62,duration:10}),
    take({id:'escalator-detail',kind:'detail',eye:[3.8,1.4,6],aim:[6.1,1.25,3],endAim:[6.1,1.5,2.5],fov:38,duration:6,stationary:true}),
    take({id:'drone-atrium-diagonal',kind:'indoor-flight',eye:[3.5,9.3,7.6],via:[2.2,9,6.5],to:[.9,8.7,5.3],aim:[-8,4.2,-11.5],endAim:[-9,4.4,-12],fov:64,duration:8}),
    take({id:'gallery',kind:'track',eye:[-10.4,7.55,3.8],to:[-10.4,7.55,1.6],aim:[2,4.7,-5.8],fov:61,duration:9}),
    take({id:'drone-west-parallel',kind:'aerial-track',eye:[layout.left-7,10,1.8],to:[layout.left-7.4,10.4,-1.2],aim:[layout.left+7,7.5,-4],endAim:[layout.left+7,7.5,-5.7],fov:59,duration:7,space:'exterior'}),
    take({id:'cafe-atrium',kind:'reveal',eye:[-3.5,7.9,-11.8],to:[-4.9,8.35,-12.1],aim:[-12,9.3,-17.5],endAim:[-12.5,10,-17.7],fov:64,duration:10}),
    // Both cafe flights stay outside the glazing. The camera looks through
    // the actual window, preserving its reflections and foreground mullions.
    take({id:'drone-cafe-west',kind:'window-drift',eye:[c.x0-5.3,9.4,c.z0+2.6],to:[c.x0-3.9,9.8,c.z0+3.8],aim:[c.x0+7.6,7.3,c.z0+4.4],endAim:[c.x0+8,7.4,c.z0+4.6],fov:48,duration:8,space:'exterior'}),
    take({id:'cafe-detail',kind:'detail',eye:[-5.7,7.6,-11.6],aim:[-8.5,6.75,-14],endAim:[-8.1,6.8,-14],fov:34,duration:5,stationary:true}),
    take({id:'cafe-window',kind:'track',eye:[-12.2,7.6,-16.3],to:[-10.5,7.6,-16.3],aim:[-16.5,9.2,-19.8],fov:60,duration:8}),
    take({id:'roof-detail',kind:'tilt',eye:[-8,8.1,-14.5],aim:[-12,12.5,-18.5],endAim:[-12,13.4,-18.2],fov:50,duration:6,stationary:true}),
    // A brief accent once per complete tour, never an establishing
    // or loading fallback. The facade movie stays physically visible.
    take({id:'led-glide',kind:'window-drift',eye:[9.2,10.7,e+4.9],to:[7.6,10.5,e+4.4],aim:[0,4.8,-3],endAim:[-.4,4.8,-3.3],fov:56,duration:5,space:'exterior',rare:true}),
    take({id:'drone-cafe-rear',kind:'window-drift',eye:[c.x0+2.2,11.8,c.z0-4.8],to:[c.x0+3.9,11.5,c.z0-3.5],aim:[c.x0+6.9,7.3,c.z0+5.7],endAim:[c.x0+7.4,7.3,c.z0+5.8],fov:46,duration:7,space:'exterior'}),
    take({id:'cafe',kind:'dolly',eye:[2,8.5,-7.8],to:[.5,8.2,-8.4],aim:[-8.5,7.5,-15],fov:62,duration:9}),
    take({id:'drone-roof-traverse',kind:'aerial-overhead',eye:[cx+8,40,cz+14],to:[cx+5,40.6,cz+13],aim:[cx,11.4,cz+7],endAim:[cx-.3,11.4,cz+6.7],fov:62,duration:8,space:'exterior'}),
    take({id:'drone-escalator-parallel',kind:'indoor-flight',eye:[3.2,8.7,.8],to:[3.2,9.1,-2.5],aim:[7.1,4.3,-4.8],endAim:[7.1,5.1,-6.2],fov:62,duration:8}),
    take({id:'atrium:reverse',kind:'crane',eye:[-8.6,4.2,-8.5],to:[-8,6.1,-8.2],aim:[0,3.4,6],endAim:[0,4.4,7],fov:60,duration:10}),
    take({id:'drone-building-close',kind:'aerial',eye:[closeX,19.5,e+21],via:[closeX+1.2,19.1,e+20.1],to:[closeX+2.4,18.7,e+19.5],aim:[cx,8.5,1],endAim:[cx+.3,8.4,.6],fov:50,duration:8,space:'exterior'}),
    take({id:'drone-gallery-cross',kind:'indoor-flight',eye:[-15.6,9,3.8],to:[-13.5,9.2,2],aim:[-5,4,-9],endAim:[-4.5,4.5,-9.5],fov:61,duration:7}),
    take({id:'arcade',kind:'track',eye:[-9,1.8,5.7],to:[-9,1.8,3.7],aim:[-10.5,3,-4.5],fov:53,duration:8}),
  ];
  if(layout.lift)shots.splice(shots.findIndex(s=>s.id==='scenery:atrium:reverse'),0,take({id:'lift',kind:'pedestal',eye:[5.2,7.6,-12.6],to:[5.6,9.1,-12.2],aim:[layout.lift.x,5.1,layout.lift.z],endAim:[layout.lift.x,6,layout.lift.z],fov:55,duration:9}));
  for(const wing of [...layout.wings].sort((a,b)=>(b.end-b.begin)-(a.end-a.begin)).slice(0,1)){
    const north=wing.id==='north',side=wing.id==='west'?-1:1,begin=wing.begin;
    shots.push(take({id:'gallery:'+wing.id,kind:'dolly',eye:north?[.7,7.55,-begin+3]:[side*(begin-3),7.55,.7],
      to:north?[.7,7.55,-begin+1.1]:[side*(begin-1.1),7.55,.7],
      aim:north?[0,7.7,-wing.end]:[side*wing.end,7.7,0],fov:60,duration:8}));
  }
  shots.push(
    take({id:'drone-rear-rise',kind:'aerial-rise',eye:[cx+18,18.3,layout.back-15],to:[cx+16.5,20.2,layout.back-14.2],aim:[cx,8.5,layout.back+13],endAim:[cx-.5,8.5,layout.back+13.5],fov:62,duration:8,space:'exterior'}),
    take({id:'drone-roof-brand',kind:'aerial-detail',eye:[-7,21.5,e+4.6],to:[-4.8,20.8,e+2.7],aim:[-.5,11.6,1],endAim:[0,11.6,.6],fov:55,duration:7,space:'exterior'}),
    take({id:'frontage',kind:'low-angle',eye:[-7.4,1.5,e+16],to:[-5.8,1.5,e+15],aim:[0,3.8,e],fov:45,duration:8,space:'exterior'}),
    take({id:'facade',kind:'hero',fitted:true,eye:[-4,7.2,e+36],to:[-2.4,7.6,e+35],aim:[0,6,e],fov:2*Math.atan(Math.max(15.6,29/Math.max(.35,aspect))/72)*180/Math.PI,duration:12,space:'exterior'}),
  );
  // The final facade stays legible while travelling gently. Every exterior
  // shot now keeps real camera motion through both edit points.
  return interleaveShopChapters(shots,shopCinemaChapters(layout).map(chapter=>chapter.map(take)));
}
