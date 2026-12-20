import test from 'node:test';import assert from 'node:assert/strict';
import {cinematicShot,cinematicTour,cinemaPose,cinemaSources,cinemaSequence} from '../public/kaubamaja3d/atrium/mall-cinema.js';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
const layout=n=>makeLayout(Array.from({length:n},(_,i)=>({id:'s'+i,status:'open',products:[]})));
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
test('idle film mixes scale, routes and details with short holds, including an empty catalogue',()=>{
 for(const n of[0,6,14,24])for(const aspect of[16/9,4/3,390/844,32/9]){
  const shots=cinematicTour(layout(n),aspect),kinds=new Set(shots.map(s=>s.cinema?.kind||s.shotType));
  assert.ok(shots.length>=18);assert.ok(kinds.size>=9);assert.equal(new Set(shots.map(s=>s.id)).size,shots.length);
  assert.ok(shots.some(s=>s.duration<=3));assert.ok(shots.some(s=>s.duration>=5));
  assert.ok(shots.filter(s=>s.id.startsWith('scenery:gallery:')).length<=1,'no three matching gallery views in a row');
  for(const s of shots){assert.ok(s.duration>=2.5&&s.duration<=5.5);assert.ok(s.fov>20&&s.fov<100);if(s.storeId)assert.ok(s.id.startsWith('scenery:shop:'));assert.equal(s.productId,undefined);}
 }
});
test('shorter edits retain the track centre and independent travel speed without replacing source images',()=>{
 const base=cinematicShot({id:'paced',eye:[0,2,0],via:[1,2,-1],to:[2,2,-3],aim:[0,2,-6],endAim:[1,2,-6],duration:8});
 const short={...base,duration:4},faster={...short,cinema:{...short.cinema,travelDuration:8/1.6}};
 const speed=shot=>distance(cinemaPose(shot,shot.duration/2).eye,cinemaPose(shot,shot.duration/2+.1).eye)/.1;
 for(const shot of[short,faster]){
  assert.deepEqual(cinemaPose(shot,shot.duration/2),cinemaPose(base,base.duration/2));
  assert.deepEqual(cinemaSources(shot),cinemaSources(base));
  assert.ok(distance(cinemaPose(shot,shot.duration).eye,cinemaPose(shot,shot.duration+.25).eye)>.01);
 }
 assert.ok(Math.abs(speed(short)/speed(base)-1)<.001);
 assert.ok(Math.abs(speed(faster)/speed(base)-1.6)<.001);
});
test('camera rides move in real metres, smoothly and within their authored path',()=>{
 for(const s of cinematicTour(layout(14))){
  if(!s.cinema){assert.equal(s.shotType,'hero');continue;}
  let previous=cinemaPose(s,0),maxSpeed=0;
  for(let f=1;f<=s.duration*60;f++){
   const pose=cinemaPose(s,f/60);assert.ok([...pose.eye,...pose.aim,pose.fov].every(Number.isFinite));
   maxSpeed=Math.max(maxSpeed,distance(pose.eye,previous.eye)*60);assert.ok(distance(pose.aim,previous.aim)<.03);previous=pose;
  }
  assert.ok(maxSpeed<.65,s.id+' moves too fast');
  if(!s.cinema.stationary)assert.ok(distance(cinemaPose(s,0).eye,previous.eye)>1.1,s.id+' should actually travel');
  assert.deepEqual(cinemaPose(s,-100),cinemaPose(s,0));
  const sources=cinemaSources(s);assert.equal(sources.length,s.cinema.stationary?1:2);assert.ok(sources.every(p=>p.fov>s.fov&&p.role==='cinema-source'));
 }
});
test('cuts show only the moving middle of every track, including pans and reversed arcs',()=>{
 for(const pass of[0,1])for(const s of cinemaSequence(cinematicTour(layout(14)),pass).filter(s=>s.cinema)){
  const c=s.cinema,part=c.stationary?'aim':'eye',points=c.stationary?c.aims:c.eyes;
  const first=cinemaPose(s,0)[part],last=cinemaPose(s,s.duration)[part];
  assert.ok(distance(first,points[c.reverse?points.length-1:0])>.001,s.id+' must enter after the track starts');
  assert.ok(distance(last,points[c.reverse?0:points.length-1])>.001,s.id+' must cut before the track ends');
  const speeds=[];
  for(let i=0;i<120;i++){
   const age=i*s.duration/120;
   speeds.push(distance(cinemaPose(s,age)[part],cinemaPose(s,age+1/60)[part])*60);
  }
  assert.ok(Math.min(...speeds)>.01,s.id+' never settles before the cut');
  assert.ok(Math.max(...speeds)/Math.min(...speeds)<1.04,s.id+' keeps an even travelling speed');
  const tail=distance(last,cinemaPose(s,s.duration+.25)[part])/.25;
  assert.ok(tail/Math.min(...speeds)>.96,s.id+' keeps moving through edit latency');
  const end=cinemaPose(s,s.duration*2)[part];
  assert.ok(distance(end,points[c.reverse?0:points.length-1])<1e-8,'the safety limit stays on the authored track');
 }
});
test('camera paths clear the floor, glass roof, cafe counter and lift shaft',()=>{
 const l=layout(24);
 for(const s of cinematicTour(l).filter(s=>s.cinema))for(let i=0;i<=100;i++){
  const {eye:[x,y,z]}=cinemaPose(s,s.duration*i/100);assert.ok(y>1.3,s.id);
  if(s.space==='exterior')continue;
  assert.ok(y<11.15,s.id+' crosses the roof');
  const lift=l.lift?.footprint;if(lift)assert.ok(!(x>lift.x0-.15&&x<lift.x1+.15&&z>lift.z0-.15&&z<lift.z1+.15),s.id+' crosses lift shaft');
  assert.ok(!(x>-15.8&&x< -6.4&&z> -19.5&&z< -17.6&&y<8),s.id+' crosses cafe counter');
 }
});
test('successive passes change both order and travel direction while sharing source photographs',()=>{
 const shots=cinematicTour(layout(14));let last;
 for(let pass=0;pass<6;pass++){
  const sequence=cinemaSequence(shots,pass);assert.equal(sequence.length,shots.length);
  assert.notEqual(sequence[0].cinema?.sourceId||sequence[0].id,last);
  for(const s of sequence){const base=shots.find(b=>b.id===(s.cinema?.sourceId||s.id));assert.deepEqual(cinemaSources(s),cinemaSources(base));
   if(s.cinema){const a=cinemaPose(s,0),b=cinemaPose(base,pass%2?base.duration:0);assert.ok(distance(a.eye,b.eye)<1e-10);assert.ok(distance(a.aim,b.aim)<1e-10);assert.equal(a.fov,b.fov);}}
  last=sequence.at(-1).cinema?.sourceId||sequence.at(-1).id;
 }
});
