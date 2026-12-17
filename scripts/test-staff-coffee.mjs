import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeBuildingLayout} from '../public/kaubamaja3d/atrium/mall-building.js';
import {MallSimulation} from '../public/kaubamaja3d/atrium/mall-simulation.js';
import {MallStaff} from '../public/kaubamaja3d/atrium/mall-staff.js';
import {blocksInfoDesk} from '../public/kaubamaja3d/atrium/mall-info-layout.js';
import {sameLevel} from '../public/kaubamaja3d/atrium/mall-cafe-layout.js';
import {visualPosition} from '../public/kaubamaja3d/atrium/mall-leisure.js';
const plan=JSON.parse(await readFile(new URL('../public/kaubamaja3d/atrium/building-plan.json',import.meta.url)));
const stores=Array.from({length:14},(_,i)=>({id:'s'+i,slug:['urgits','argentum-estonicum','kruk-kruk','moreamoreceramics'][i]||'store-'+i,status:'open',products:[]}));
function setup(){const events=[],layout=makeBuildingLayout(plan,stores),sim=new MallSimulation(layout,e=>events.push(e)),staff=new MallStaff({lift:sim.lift,coffee:{firstBreak:1,drinkSeconds:32,breakSeconds:5}});staff.setLayout(layout);sim.ambientObstacles=[...staff.actors,staff.coffee.actor];return{sim,staff,events};}
function step({sim,staff},seconds,check=()=>false){for(let i=0;i<seconds*30;i++){sim.advance(1/30,0);staff.advance(1/30,sim.people);if(check())return;}}
test('one continuous cup journey uses the shared lift, drinking at the desk and both escalators without a visitor event',()=>{
 const env=setup(),{sim,staff,events}=env,c=staff.coffee,phases=new Set(),owners=new Set();let previous={...c.actor},cup={...c.state.cup.position};
 step(env,700,()=>{
  phases.add(c.phase);owners.add(c.cup.owner);const a=c.actor,p=c.cup.position;
  assert.ok(Math.hypot(a.x-previous.x,a.z-previous.z)<.06,'receptionist must never teleport');assert.ok(Math.abs(a.floorHeight-previous.floorHeight)<.07);
  if(p&&cup)assert.ok(Math.hypot(p.x-cup.x,p.y-cup.y,p.z-cup.z)<.35,JSON.stringify({phase:c.phase,from:cup,to:p}));
  if(sim.lift.state.phase==='moving')assert.equal(sim.lift.state.door,0);
  if(a.liftTrip?.mode==='riding'){assert.equal(a.x,sim.layout.lift.x);assert.equal(a.floorHeight,sim.lift.state.y);}
  assert.ok(blocksInfoDesk(sim.layout.info,c.points.home.x,c.points.home.z,.56),'public navigation must still exclude the desk enclosure');
  previous={...a};cup=p?{...p}:null;return c.cycles===1;
 });
 assert.equal(c.cycles,1,JSON.stringify(c.state));
 for(const phase of ['going_up','brew','receive','going_down','drinking','front_place','escalator_down','collect','escalator_up','wash_place'])assert.ok(phases.has(phase),phase);
 for(const owner of ['cafe','ambient:barista','info-attendant','desk','front'])assert.ok(owners.has(owner),owner);
 assert.equal(sim.people.length,0);assert.equal(sim.actors.has('info-attendant'),false);assert.deepEqual(events,[]);assert.equal(c.cup.owner,'cafe');assert.equal(c.cup.fill,0);assert.equal(c.barista.floorHeight,5.85);
});
test('a coffee break waits for information desk customers and shares lift capacity',()=>{
 const env=setup(),{sim,staff}=env;const customer={id:'customer',x:4.7,z:-10.15,radius:.56,scale:1.4,infoVisit:{},intent:{support:true}};
 for(let i=0;i<90;i++)staff.advance(1/30,[customer]);assert.equal(staff.coffee.phase,'idle');
 step(env,15,()=>staff.coffee.actor.liftTrip?.mode==='approach');assert.ok(staff.coffee.actor.liftTrip);
 const a={id:'guest',x:12.1,z:-15,radius:.56,path:[]};sim.actors.set(a.id,a);assert.equal(sim.lift.request(a,0),true);assert.equal(sim.lift.available(0),false);sim.actors.delete(a.id);
});
test('catalogue refresh preserves both the occupied lift and a server on the escalator',()=>{
 const env=setup(),{sim,staff}=env,c=staff.coffee;
 for(const predicate of [()=>c.actor.liftTrip?.mode==='riding'&&c.actor.floorHeight>1,()=>c.phase==='escalator_down'&&c.barista.floorHeight<5]){
  step(env,600,predicate);assert.ok(predicate(),JSON.stringify(c.state));
  const before=[c.actor.x,c.actor.z,c.actor.floorHeight,c.barista.x,c.barista.z,c.barista.floorHeight,c.phase,sim.lift.state.passenger];
  const layout=makeBuildingLayout(plan,stores);staff.setLayout(layout);sim.setLayout(layout);
  assert.deepEqual([c.actor.x,c.actor.z,c.actor.floorHeight,c.barista.x,c.barista.z,c.barista.floorHeight,c.phase,sim.lift.state.passenger],before);
  assert.equal(layout.info.attendant,c.actor);
 }
 step(env,400,()=>c.cycles>0);assert.equal(c.cycles,1);
});
test('the ambient coffee round completes alongside guests using the lift and escalators',()=>{
 const env=setup(),{sim,staff}=env,c=staff.coffee,stamp=new Date(0).toISOString();c.nextAt=35;
 sim.observe({server_time:stamp,stores,visitors:Array.from({length:2},(_,i)=>({id:'busy-'+i,store_id:null,entered_at:stamp,activity_at:stamp,seen_at:stamp})),events:[]});
 step(env,25);assert.equal(sim.people.length,2);for(const a of sim.people)assert.ok(sim.cafe.visit(a,{via:'lift'}));
 const returned=new Set();step(env,1000,()=>{
  for(const a of sim.people){if(a.lastCafe)returned.add(a.id);for(const b of[c.actor,c.barista]){
   if(sameLevel(a,b)){const p=visualPosition(a),q=visualPosition(b);assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=a.radius+b.radius+.035,JSON.stringify({guest:a.phase,staff:c.phase,a:p,b:q}));}
  }}return c.cycles>0&&returned.size===2;
 });
 assert.ok(c.cycles>0,JSON.stringify(c.state));assert.equal(returned.size,2);assert.ok(!sim.actors.has(c.actor.id));
});
test('a persistently blocked cafe postpones the break and the receptionist walks back to work',()=>{
 const env=setup(),{sim,staff}=env,c=staff.coffee,stamp=new Date(0).toISOString();c.nextAt=35;c.breakSeconds=300;
 sim.observe({server_time:stamp,stores,visitors:Array.from({length:4},(_,i)=>({id:'busy-'+i,store_id:null,entered_at:stamp,activity_at:stamp,seen_at:stamp})),events:[]});
 step(env,25);for(const a of sim.people)sim.cafe.visit(a,{via:'lift'});
 step(env,600,()=>c.deferred===1&&c.phase==='idle');
 assert.equal(c.deferred,1);assert.equal(c.phase,'idle');assert.equal(c.cup.owner,'cafe');assert.equal(c.cup.fill,0);assert.ok(Math.abs(c.actor.floorHeight-.065)<1e-8);assert.equal(c.actor.coffeeAction.kind,'type');assert.ok(!c.barista.coffeeDuty);
});
