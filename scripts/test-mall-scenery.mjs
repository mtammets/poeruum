import test from 'node:test';
import assert from 'node:assert/strict';
import {SceneryDirector,sceneryShots,overviewShot} from '../public/kaubamaja3d/atrium/mall-scenery.js';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {advanceFraming,motionFraming} from '../public/kaubamaja3d/atrium/mall-framing.js';
import {cinemaSources} from '../public/kaubamaja3d/atrium/mall-cinema.js';
import {facadeScreenBounds} from '../public/kaubamaja3d/atrium/facade-screen-layout.js';

const overview={id:'overview'},shots=[{id:'tree',duration:24},{id:'entrance',duration:26}];
function stage(){return{shot:overview,ready:new Set(['overview']),pending:null,cancelled:0,
  preload(shot){if(!this.ready.has(shot.id))this.pending=shot;},
  cancelPreload(){this.pending=null;this.cancelled++;},
  commitShot(shot){if(!this.ready.has(shot.id))return false;this.shot=shot;return true;}
};}

test('quiet coverage waits before leaving the overview, prepares ahead and holds each visible shot',()=>{
  const d=new SceneryDirector(),s=stage();
  d.update(s,shots,overview,0);d.update(s,shots,overview,6);assert.equal(s.pending,null);
  d.update(s,shots,overview,7);assert.equal(s.pending.id,'tree');assert.equal(s.shot,overview);
  s.ready.add('tree');d.update(s,shots,overview,11);assert.equal(s.shot,overview);
  assert.equal(d.update(s,shots,overview,12),true);assert.equal(s.shot.id,'tree');
  s.ready.add('entrance');d.update(s,shots,overview,35.9);assert.equal(s.shot.id,'tree');
  d.update(s,shots,overview,36);assert.equal(s.shot.id,'entrance');
  d.update(s,shots,overview,61.9);assert.equal(s.shot.id,'entrance');
  d.update(s,shots,overview,62);assert.equal(s.shot.id,'tree');
});

test('slow background preparation never shortens a scenic hold or commits an incomplete view',()=>{
  const d=new SceneryDirector(),s=stage();
  d.update(s,shots,overview,0);d.update(s,shots,overview,30);
  assert.equal(s.shot,overview);assert.equal(d.state.started,null);
  s.ready.add('tree');d.update(s,shots,overview,40);assert.equal(d.state.started,40);
  s.ready.add('entrance');d.update(s,shots,overview,63);assert.equal(s.shot.id,'tree');
  d.update(s,shots,overview,64);assert.equal(s.shot.id,'entrance');
});

test('activity cancels a pending scenic view and a later quiet period gets its own grace time',()=>{
  const d=new SceneryDirector(),s=stage();
  d.update(s,shots,overview,0);d.update(s,shots,overview,7);
  d.reset(s);assert.equal(s.pending,null);assert.equal(d.state.active,false);assert.equal(d.state.planned,null);
  s.ready.add('tree');d.update(s,shots,overview,80);d.update(s,shots,overview,91);assert.equal(s.shot,overview);
  d.update(s,shots,overview,92);assert.equal(s.shot.id,'tree');
  d.reset(s);d.update(s,shots,overview,110);assert.equal(s.shot,overview);
  s.ready.add('entrance');d.update(s,shots,overview,122);assert.equal(s.shot.id,'entrance','resume the sequence after activity');
});

test('next-view control waits for the image once, then returns to normal long holds',()=>{
  const d=new SceneryDirector(),s=stage();
  d.update(s,shots,overview,0,{force:true});assert.equal(s.shot,overview);assert.equal(d.forced,true);
  s.ready.add('tree');d.update(s,shots,overview,2);assert.equal(s.shot.id,'tree');assert.equal(d.forced,false);
  s.ready.add('entrance');d.update(s,shots,overview,25);assert.equal(s.shot.id,'tree');
  d.update(s,shots,overview,26);assert.equal(s.shot.id,'entrance');
});

test('automatic editing visits every camera once before changing the next pass',()=>{
  const shots=sceneryShots(makeLayout([])),d=new SceneryDirector(),s=stage();
  s.hasShot=shot=>s.ready.has(shot.cinema?.sourceId||shot.id);
  s.commitShot=function(shot){if(!this.hasShot(shot))return false;this.shot=shot;return true;};
  for(const shot of shots)s.ready.add(shot.id);
  const seen=[];for(let i=0;i<shots.length*2;i++){d.update(s,shots,overview,i*30,{force:true});seen.push(s.shot.cinema?.sourceId||s.shot.id);}
  assert.deepEqual(seen.slice(0,shots.length),shots.map(s=>s.id));
  assert.deepEqual(new Set(seen.slice(shots.length)),new Set(shots.map(s=>s.id)));
  assert.notDeepEqual(seen.slice(0,shots.length),seen.slice(shots.length));
  assert.notEqual(seen[shots.length-1],seen[shots.length]);
});

test('short details prepare the following ride while the preceding wide is still visible',()=>{
  const shots=sceneryShots(makeLayout([])),d=new SceneryDirector(),s=stage(),prepared=[];
  s.preparationSeconds=3.2;s.hasShot=shot=>s.ready.has(shot.id);
  s.preload=shot=>prepared.push(shot.id);
  s.ready.add(shots[0].id);d.update(s,shots,overview,0,{force:true});
  s.ready.add(shots[1].id);d.update(s,shots,overview,4);
  assert.ok(prepared.includes(shots[2].id));assert.equal(s.shot.id,shots[0].id);
  d.update(s,shots,overview,shots[0].duration);assert.equal(s.shot.id,shots[1].id);
});

test('legacy cached visitor framing remains bounded and freezes when paused',()=>{
  const motion={startZoom:1.15,zoom:1.35,seconds:10,pan:[[-.02,0],[0,.015],[.04,0]]};
  const crop=motionFraming(motion,4);
  assert.deepEqual(advanceFraming(crop,null,{...motion,age:40,dt:0}),crop);
  for(let i=0;i<400;i++){const f=motionFraming(motion,i/30);for(const axis of['x','y'])assert.ok(Math.abs(f[axis])<=(1-1/f.zoom)/2);}
});

function cinematicStage(){
 const s=stage();
 s.hasShot=shot=>s.ready.has(shot.cinema?.sourceId||shot.sourceId||shot.id);
 s.commitShot=function(shot){if(!this.hasShot(shot))return false;this.shot=shot;return true;};
 return s;
}
test('a late next view cuts to a moving prepared overview without skipping the pending chapter',()=>{
 const shots=sceneryShots(makeLayout([])),d=new SceneryDirector(),s=cinematicStage();
 s.ready.add(shots[0].id);d.update(s,shots,overview,0,{force:true});
 const due=shots[0].duration;d.update(s,shots,overview,due-.01);assert.equal(s.shot.id,shots[0].id);
 assert.equal(d.update(s,shots,overview,due),true);assert.ok(s.shot.bridge);
 assert.equal(s.shot.sourceShot,overview);assert.equal(s.shot.sourceId,overview.id);assert.equal(d.cursor,1);assert.equal(d.plan.id,shots[1].id);
 const a=motionFraming(s.shot.motion,0),b=motionFraming(s.shot.motion,1),c=motionFraming(s.shot.motion,5);
 assert.ok(a.zoom>1);assert.ok(Math.abs((b.zoom-a.zoom)-(c.zoom-b.zoom)/4)<1e-10);
 s.ready.add(shots[1].id);d.update(s,shots,overview,due+s.shot.duration);
 assert.equal(s.shot.id,shots[1].id);assert.equal(d.cursor,2,'the delayed chapter is still shown');
});
test('a prepared earlier ride can cover a late cut with the same photographs and a fresh moving entry',()=>{
 const shots=sceneryShots(makeLayout([])),d=new SceneryDirector(),s=cinematicStage();
 for(const shot of shots.slice(0,2))s.ready.add(shot.id);
 d.update(s,shots,overview,0,{force:true});d.update(s,shots,overview,shots[0].duration);
 const due=shots[0].duration+shots[1].duration;d.update(s,shots,overview,due);
 assert.ok(s.shot.bridge);assert.ok(s.shot.cinema);assert.equal(d.cursor,2);
 assert.deepEqual(cinemaSources(s.shot),cinemaSources(shots[0]));assert.equal(s.shot.cinema.reverse,true);
 assert.equal(d.plan.id,shots[2].id);d.reset(s);assert.equal(d.previous,null);
});

test('recurring overviews stay behind the facade, leaving one brief LED accent per tour',()=>{
 for(const count of[0,6,14,60]){
  const layout=makeLayout(Array.from({length:count},(_,i)=>({id:'s'+i,status:'open',products:[]}))),tour=sceneryShots(layout);
  const rare=tour.filter(s=>s.rare);assert.equal(rare.length,1);assert.equal(rare[0].id,'scenery:led-glide');assert.equal(rare[0].duration,5);
  assert.ok(rare[0].duration/tour.reduce((sum,s)=>sum+s.duration,0)<.021,'LED close-up is a short accent');
  for(const side of[-1,1])for(const aspect of[.46,1,16/9,2.5]){
   const shot=overviewShot(layout,aspect,side);assert.ok(shot.z+shot.offset[2]<facadeScreenBounds(layout.entrance).z-.5);
   assert.ok(shot.height+shot.offset[1]<11.15);assert.ok(!shot.rare);
  }
 }
});

test('a late cut never replays the rare LED close-up as a loading bridge',()=>{
 const shots=sceneryShots(makeLayout([])),rare=shots.find(s=>s.rare),normal=shots.find(s=>s.id==='scenery:atrium'),d=new SceneryDirector(),s=cinematicStage();
 s.ready.add(rare.id);s.ready.add(normal.id);s.shot=normal;d.quietSince=0;d.current=normal;d.previous=rare;d.started=0;d.cursor=1;
 assert.equal(d.update(s,shots,overview,normal.duration),true);assert.ok(s.shot.bridge);assert.equal(s.shot.sourceShot,overview);assert.ok(!s.shot.rare);
});
