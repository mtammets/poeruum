import test from 'node:test';
import assert from 'node:assert/strict';
import {MallStoryDirector} from '../public/kaubamaja3d/atrium/mall-story-director.js';
import {arrivalViews,storyCandidates,storyCoverage,storyView,storyCut} from '../public/kaubamaja3d/atrium/mall-story-shots.js';
import {SceneryDirector,overviewShot,sceneryShots} from '../public/kaubamaja3d/atrium/mall-scenery.js';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {cinemaPose,cinemaEndTime} from '../public/kaubamaja3d/atrium/mall-cinema.js';
import {actorIntersectsFrame} from '../public/kaubamaja3d/atrium/mall-entrance-framing.js';
import {CAFE_FLOOR} from '../public/kaubamaja3d/atrium/mall-cafe-layout.js';
import {PerspectiveCamera,Vector3} from '../public/kaubamaja3d/vendor/three.module.min.js';

const layout=makeLayout(Array.from({length:6},(_,i)=>({id:'s'+i,status:'open',products:[{id:'p'+i,name:'Artwork'}]})));
const wall=1800000000000;
const source=s=>s.cinema?.sourceId||s.sourceId||s.id;
function fixture({aspect=1.8,delay=0}={}){
  const overview=overviewShot(layout,aspect),tour=sceneryShots(layout,aspect),scenery=new SceneryDirector(),film=new MallStoryDirector();
  let time=0,cut=0;
  const stage={aspect,shot:overview,ready:new Set([source(overview)]),requests:new Map(),preparationSeconds:1.6,
    visibility:()=>({clear:true,visibleFraction:1}),reserveShot(s){this.reserved=s;},
    hasShot(s){return this.ready.has(source(s));},
    preload(s){if(!this.hasShot(s)&&!this.requests.has(source(s)))this.requests.set(source(s),{s,at:time});},
    cancelPreload(){this.requests.clear();},
    commitShot(s){if(!this.hasShot(s))return false;this.shot=s;cut=time;return true;},
    get shotAge(){return time-cut;},
    get diagnostics(){return{cinema:this.shot.cinema?{age:time-cut}:null};}};
  const tick=(next,actors=[],waiting=[])=>{
    time=next;for(const [id,p] of stage.requests)if(time-p.at>=delay){stage.ready.add(id);stage.requests.delete(id);}
    if(!film.update(stage,{layout,actors,waiting,time,wallTime:wall+time*1000,scenery,tour,overview}))scenery.update(stage,tour,overview,time);
  };
  return{stage,film,scenery,tour,overview,tick};
}
function person(id='visitor',store=0){
  const shop=layout.shops[store],frame=shop.gallery[0];
  return{id,...frame.spot,phase:'in_store',inside:shop.id,targetShop:shop,focusProduct:frame,scale:1.46,
    intent:{storeId:shop.id,product:frame.product.id,entered:wall-60000},moving:false,path:[]};
}
function entrant(id,at=0){return{id,...layout.spawn,z:32,phase:'entering',scale:1.46,moving:false,path:[],intent:{entered:wall+at*1000,storeId:null}};}

test('arrival coverage keeps the entire spawn offscreen and admits a visible approach on portrait and wide displays',()=>{
  for(const aspect of[.46,.75,.918,1,1.24,1.3,1.8,2.38,3.5]){
    const shot=arrivalViews(layout,aspect).wide,camera=new PerspectiveCamera(shot.fov,aspect,.08,400);
    camera.position.set(shot.x+shot.offset[0],shot.height+shot.offset[1],shot.z+shot.offset[2]);camera.lookAt(shot.x,shot.height,shot.z);camera.updateMatrixWorld();
    assert.equal(actorIntersectsFrame((x,y,z)=>new Vector3(x,y,z).project(camera),layout.spawn),false,'spawn at aspect '+aspect);
    assert.ok([33,32,31,30,29].some(z=>storyCoverage({aspect},shot,{...entrant('a'),z},{seconds:0})),'a walking visitor becomes legible');
    assert.ok(shot.fov<100);assert.equal(arrivalViews(layout,aspect).wide,shot,'reusable entrance, not a new image every poll');
  }
});

test('an anonymous new arrival interrupts a visitor scene at a readable cut and heartbeat polls never restart it',()=>{
  const f=fixture(),old=person();
  for(let t=0;t<12;t+=.2)f.tick(t,[old]);
  const newcomer=entrant('new',12),before=f.film.history.length;
  for(let t=12;t<16;t+=.2)f.tick(t,[old,newcomer]);
  const cuts=f.film.history.slice(before),arrival=cuts.find(c=>c.beat==='arrival');
  assert.ok(arrival);assert.equal(arrival.subjectId,'new');assert.ok(arrival.time-12<=2.6);
  const began=f.film.episode.started;
  for(let t=16;t<18;t+=.2){newcomer.intent.seenAt=wall+t*1000;f.tick(t,[old,newcomer]);}
  assert.equal(f.film.episode.started,began);assert.equal(f.film.history.filter(c=>c.beat==='arrival'&&c.subjectId==='new').length,1);
  assert.equal(f.stage.reserved.role,'entry-outside');
});

test('a group entering the same frame receives one introduction instead of cutting once per heartbeat or person',()=>{
  const f=fixture();for(let t=0;t<10;t+=.2)f.tick(t);
  const crowd=[entrant('a',10),entrant('b',10),entrant('c',10)];
  for(let t=10;t<18;t+=.2)f.tick(t,crowd);
  assert.equal(f.film.history.filter(c=>c.beat==='arrival').length,1);
  assert.ok(crowd.every(a=>f.film.records.get(a.id).arrivalShown));
});

test('one arrival does not alternate between the same two angles until its time limit',()=>{
  const f=fixture(),a=entrant('a');for(let t=0;t<27;t+=.2)f.tick(t,[a]);
  const views=f.film.history.filter(c=>c.subjectId==='a'&&!c.bridge).map(c=>c.shot);
  assert.equal(new Set(views).size,views.length);
  assert.ok(f.film.history.some(c=>c.beat==='release'));
});

test('product scenes progress from a readable room to the object and reaction, then return to an exterior',()=>{
  const f=fixture(),a=person();for(let t=0;t<40;t+=.2)f.tick(t,[a]);
  const history=f.film.history,detail=history.findIndex(c=>c.beat==='detail'),reaction=history.findIndex(c=>c.beat==='reaction'),release=history.findIndex(c=>c.beat==='release');
  assert.ok(detail>0);assert.ok(reaction>detail);assert.ok(release>reaction);
  assert.ok(history[detail].cinema&&history[reaction].cinema,'close coverage travels in 3D');
  assert.ok(history[release].exterior);assert.ok(history[release].time-history[0].time<=28);
  assert.ok(f.scenery.cursor>0,'architecture continues after a visitor scene');
});

test('slow preparation never selects an unfinished view and an obsolete product plan is discarded',()=>{
  const f=fixture({delay:4}),a=person();
  for(let t=0;t<12;t+=.2){f.tick(t,[a]);assert.ok(f.stage.hasShot(f.stage.shot));}
  const before=f.film.plan;
  a.focusProduct={...a.focusProduct,product:{...a.focusProduct.product,id:'changed'}};a.intent.product='changed';
  f.tick(12,[a]);assert.notEqual(f.film.plan,before);
  for(let t=12.2;t<45;t+=.2){f.tick(t,[a]);assert.ok(f.stage.hasShot(f.stage.shot));}
  assert.ok(f.film.history.some(c=>c.beat==='release'),'a preparation delay cannot trap the film in an endless follow');
});

test('two persistent guests receive separate scenes, with architectural releases between them',()=>{
  const f=fixture(),a=person('a',0),b=person('b',1);
  for(let t=0;t<78;t+=.2)f.tick(t,[a,b]);
  const subjects=new Set(f.film.history.filter(c=>c.subjectId).map(c=>c.subjectId));
  assert.deepEqual(subjects,new Set(['a','b']));assert.ok(f.film.history.filter(c=>c.beat==='release').length>=2);
  const before=f.film.history.filter(c=>c.subjectId==='a').length;
  for(let t=78;t<84;t+=.2)f.tick(t,[]);
  assert.equal(f.film.history.filter(c=>c.subjectId==='a').length,before,'removed guests cannot be selected by old plans');
});

test('moving story poses keep source metadata and change real camera position without changing actor identity',()=>{
  const a=person();
  for(const aspect of[.46,.918,1.8,2.5])for(const beat of['establish','detail','reaction']){
    const shots=storyCandidates(layout,a,aspect,beat);assert.ok(shots.length);
    const moving=shots.find(s=>s.cinema&&storyCoverage({aspect},s,a));assert.ok(moving,beat+' '+aspect);
    const first=cinemaPose(moving,0),last=cinemaPose(moving,moving.duration);
    assert.ok(Math.hypot(...last.eye.map((v,i)=>v-first.eye[i]))>.04);
    const view=storyView(moving,2);assert.equal(view.storeId,moving.storeId);assert.equal(view.productId,moving.productId);
    assert.notEqual(storyView(moving,0).id,view.id,'visibility caching distinguishes moving camera poses');
  }
});

test('a guest in the upper gallery gets coverage from that gallery rather than the cafe',()=>{
  const a={id:'gallery-visitor',x:20,z:0,floorHeight:CAFE_FLOOR,upperVisit:{},phase:'upper_walk',
    scale:1.46,angle:Math.PI/2,moving:true,path:[{x:26,z:0}],intent:{}};
  for(const aspect of[.46,.762,2.38]){
    const shots=storyCandidates(layout,a,aspect);
    assert.ok(shots.some(s=>s.id.includes('upper:')&&storyCoverage({aspect},s,a)));
  }
});

test('returning to the architecture programme holds the release instead of jumping to an unrelated overview',()=>{
  const f=fixture(),release=f.tour.find(s=>s.space==='exterior');f.stage.ready.add(release.id);f.stage.commitShot(release);
  f.scenery.resume(f.stage,20);f.scenery.update(f.stage,f.tour,f.overview,21);
  assert.equal(f.stage.shot,release);assert.equal(f.scenery.started,20);
});

test('resizing during a visitor scene recomposes the next shot without restarting the episode',()=>{
  const f=fixture(),a=person();for(let t=0;t<10;t+=.2)f.tick(t,[a]);
  const episode=f.film.episode,started=episode.started,beat=episode.beat;
  f.stage.aspect=.75;f.film.resize(f.stage);
  assert.equal(f.film.episode,episode);assert.equal(episode.started,started);assert.equal(episode.beat,beat);
  for(let t=10;t<40;t+=.2)f.tick(t,[a]);
  assert.ok(f.film.history.some(c=>c.beat==='reaction'));
  assert.ok(f.film.history.some(c=>c.beat==='release'));
});

test('a retained image after resize cannot reset the edit clock and strand the product reaction',()=>{
  const f=fixture({delay:2}),a=person();let time=0;
  for(;time<30&&!f.film.history.some(c=>c.beat==='detail');time+=.2)f.tick(time,[a]);
  assert.equal(f.stage.shot.framing,'product');
  const detail=f.stage.shot.id,age=Object.getOwnPropertyDescriptor(f.stage,'shotAge').get;
  Object.defineProperty(f.stage,'shotAge',{get(){return this.shot.id===detail?0:age.call(this);}});
  f.stage.aspect=.809;f.film.resize(f.stage);
  for(const end=time+25;time<end;time+=.2)f.tick(time,[a]);
  assert.ok(f.film.history.some(c=>c.beat==='reaction'));
  assert.ok(f.film.history.some(c=>c.beat==='release'));
  assert.notEqual(f.stage.shot.id,detail);
});

test('the portrait threshold makes a readable cut from the approach and covers the walk through the door',()=>{
  const stage={aspect:.762},shots=arrivalViews(layout,stage.aspect);
  const a={...entrant('a'),x:-.68,z:12.8,moving:true,path:[{x:-.68,z:8}]};
  const cut=storyCut(stage,shots.approach,shots.threshold,a,{age:5.2});
  assert.ok(cut.allowed);assert.ok(cut.contrast>1.4);assert.equal(cut.reversed,false);
  assert.ok(storyCoverage(stage,shots.threshold,a,{seconds:3.5}));
});

test('a late product detail finishes with one reaction even when a resize meets the episode limit',()=>{
  const f=fixture({delay:2}),a=person();let time=0;
  for(;time<30&&!f.film.history.some(c=>c.beat==='detail');time+=.2)f.tick(time,[a]);
  const detailAt=time;assert.equal(f.stage.shot.framing,'product');
  f.film.episode.started=time-22;f.film.episode.cuts=4;
  f.stage.aspect=.809;f.film.resize(f.stage);
  for(;time<detailAt+20;time+=.2)f.tick(time,[a]);
  const reactions=f.film.history.filter(c=>c.beat==='reaction');
  assert.equal(reactions.length,1);
  const release=f.film.history.find(c=>c.beat==='release');
  assert.ok(release.time>reactions[0].time);assert.ok(release.time-detailAt<20);
});

test('a late first visitor shot cannot freeze the outgoing shop ride during the handoff',()=>{
  const f=fixture({delay:4}),a=person();
  for(let t=0;t<16;t+=.2)f.tick(t);
  const room=f.tour.find(s=>s.interior&&s.storeId===a.inside);
  f.stage.ready.add(source(room));f.stage.commitShot(room);f.scenery.resume(f.stage,16);
  f.film.lastShot=room.id;f.film.cutAt=16;
  for(let t=16;t<39;t+=.2){
    f.tick(t,t>=19?[a]:[]);
    if(f.stage.shot.cinema)assert.ok(f.stage.shotAge<cinemaEndTime(f.stage.shot)-.02,
      f.stage.shot.id+' reached the camera endpoint while preparing the visitor');
  }
  const firstVisitor=f.film.history.find(c=>c.subjectId===a.id);
  assert.ok(firstVisitor);assert.ok(f.film.history.some(c=>c.bridge&&c.time<firstVisitor.time));
});

test('prewarming the arrival does not restart an opening overview that still has travel left',()=>{
  const f=fixture({delay:8});
  for(let t=0;t<7.8;t+=.2)f.tick(t);
  assert.equal(f.stage.shot.id,f.overview.id);
  assert.equal(f.film.history.length,0);
});

test('visitor cuts reject a near-identical framing and an unmotivated reversal of screen direction',()=>{
  const a={id:'walker',x:0,z:0,scale:1.46,moving:true,path:[{x:0,z:-5}]},stage={aspect:1.8};
  const wide={id:'wide',x:0,z:0,height:1.55,offset:[8,2.4,10],perspective:true,fov:55,role:'walking'};
  assert.equal(storyCut(stage,wide,{...wide,id:'tiny-angle',offset:[7.7,2.4,10]},a).allowed,false);
  const reversed=storyCut(stage,wide,{...wide,id:'across-line',offset:[-8,2.4,10]},a);
  assert.equal(reversed.allowed,false);assert.equal(reversed.reversed,true);
  const closer=storyCut(stage,wide,{...wide,id:'closer',offset:[4.4,1.8,5.5]},a);
  assert.equal(closer.allowed,true);assert.ok(closer.contrast>1.4);
});

test('slow preparation, a changed product and a departing subject cannot park a camera while the editor waits',()=>{
  const f=fixture({delay:8}),a=person();
  for(let t=0;t<90;t+=.2){
    if(t>=25&&a.intent.product!=='replacement'){
      a.intent.product='replacement';a.focusProduct={...a.focusProduct,product:{...a.focusProduct.product,id:'replacement'}};
    }
    f.tick(t,t<45?[a]:[]);
    const shot=f.stage.shot,end=shot.cinema?cinemaEndTime(shot):shot.motion.seconds;
    assert.ok(f.stage.shotAge<end-.02,shot.id+' must remain moving through slow preparation and departure');
    assert.ok(f.stage.hasShot(shot),'waiting never exposes an unfinished shot');
  }
  assert.ok(f.film.history.some(c=>c.bridge));
  assert.ok(f.film.history.some(c=>c.beat==='release'));
  assert.equal(f.film.state.subjectId,null);
});

test('the product insert motivates a cut from the visitor to the object and back to the reaction',()=>{
  const a=person(),stage={aspect:1.8};
  const candidates=beat=>storyCandidates(layout,a,stage.aspect,beat).find(s=>s.role==='product');
  const wide=candidates('establish'),detail=candidates('detail'),reaction=candidates('reaction');
  assert.equal(storyCut(stage,wide,detail,a).reason,'look-object-reaction');
  assert.equal(storyCut(stage,detail,reaction,a).allowed,true);
});
