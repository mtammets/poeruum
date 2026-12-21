import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createMallVisitProjector} from '../shared/mall-live-server.mjs';
import {LivePopulation} from '../public/kaubamaja3d/atrium/live-population.js';
import {makeBuildingLayout} from '../public/kaubamaja3d/atrium/mall-building.js';
import {MallSimulation} from '../public/kaubamaja3d/atrium/mall-simulation.js';
import {MallStaff} from '../public/kaubamaja3d/atrium/mall-staff.js';

const plan=JSON.parse(await readFile(new URL('../public/kaubamaja3d/atrium/building-plan.json',import.meta.url)));
const stores=plan.rooms.filter(room=>room.storeId).map(room=>({id:room.storeId,slug:room.role||'store-'+room.slot,status:'open',products:[]}));
const instant=Date.parse('2026-12-20T12:00:00Z'),stamp=n=>new Date(n).toISOString();
function setup(count=1,variant=0){
  const project=createMallVisitProjector(),population=new LivePopulation(),layout=makeBuildingLayout(plan,stores),events=[];
  const sim=new MallSimulation(layout,event=>events.push(event));
  const staff=new MallStaff({lift:sim.lift,cafe:sim.cafe,coffee:{firstBreak:10000}});staff.setLayout(layout);
  sim.ambientObstacles=[...staff.actors,staff.coffee.actor];
  let now=instant,steps=0;
  const visitors=Array.from({length:count},(_,i)=>({id:'source-'+i,active:true,store_id:null,product_id:null,reading_active:true,entered_at:stamp(instant),activity_at:stamp(instant),seen_at:stamp(instant)}));
  const feed=()=>{
    const snapshot=project({server_time:stamp(now),stores,visitors:visitors.map(v=>({...v,seen_at:stamp(now)})),events:[]},now);
    // Stable fixture appearances/paces make movement regressions reproducible;
    // the real projector's identity and privacy contract is tested separately.
    snapshot.visitors.forEach((v,i)=>{v.id='web-visit:'+createHash('sha256').update(`reader-fixture:${variant}:${i}`).digest('hex').slice(0,24);});
    population.update(snapshot,now,new Set(stores.map(s=>s.id)));
    sim.observe({server_time:stamp(now),stores:layout.shops,events:[],visitors:population.visitors(now)});
  };
  const advance=(seconds,done=()=>false)=>{
    for(let i=0;i<seconds*30;i++){
      now+=1000/30;if(steps++%30===0)feed();sim.advance(1/30,now);staff.advance(1/30,sim.people);
      if(done())return true;
    }
    return false;
  };
  const details=()=>JSON.stringify({people:sim.people.map(a=>({id:a.id,phase:a.phase,x:a.x,z:a.z,mode:a.cafeVisit?.mode,goal:a.goal})),staff:staff.actors.map(a=>({staff:a.staff,phase:a.phase,x:a.x,z:a.z})),coffee:staff.coffee.phase,orders:staff.orders.phase});
  feed();return{sim,staff,visitors,feed,advance,events,details};
}

test('public reading visits keep an anonymous actor through product changes without article or device details',()=>{
  const project=createMallVisitProjector();
  const raw={server_time:stamp(instant),stores:[{id:'shop',status:'open',products:[{id:'product'}]}],visitors:[{
    id:'source-reader',seen_at:stamp(instant),entered_at:stamp(instant),activity_at:stamp(instant),store_id:null,
    reading_active:true,article:'private-title',sign:'aries',device_type:'mobile'}]};
  const first=project(raw,instant).visitors[0];assert.match(first.id,/^web-visit:[a-f0-9]{24}$/);assert.equal(first.reading_active,true);assert.equal(first.product_id,null);
  raw.visitors[0]={...raw.visitors[0],store_id:'shop',product_id:'product'};
  const next=project(raw,instant).visitors[0];assert.equal(next.id,first.id);assert.equal(next.reading_active,false);assert.equal(next.product_id,'product');assert.equal(next.device_type,null);
  assert.ok(!/source-reader|private-title|aries|mobile/.test(JSON.stringify([first,next])));
});

test('a reader orders from the real barista, remains reading, then the same actor walks to the selected shop',()=>{
  const env=setup(),{sim,staff,visitors,advance}=env,phases=new Set(),service=new Set();
  assert.ok(advance(240,()=>{
    const a=sim.people[0];if(a)phases.add(a.phase);service.add(staff.orders.phase);
    return a?.phase==='cafe_seated';
  }),JSON.stringify(sim.people.map(a=>({phase:a.phase,x:a.x,z:a.z,goal:a.goal,visit:a.cafeVisit}))));
  const a=sim.people[0],id=a.id;
  assert.equal(a.leisure,'newspaper');assert.equal(a.cafeVisit.received,true);assert.equal(sim.cafe.cups.size,1);
  for(const phase of['cafe_order','cafe_receive','cafe_settling'])assert.ok(phases.has(phase),phase);
  for(const phase of['brew','take','offer'])assert.ok(service.has(phase),phase);
  advance(90);assert.equal(a.phase,'cafe_seated');assert.equal(a.id,id);
  visitors[0].reading_active=false;visitors[0].store_id=stores[0].id;env.feed();
  assert.ok(advance(180,()=>a.phase==='in_store'),JSON.stringify({phase:a.phase,x:a.x,z:a.z,visit:a.cafeVisit}));
  assert.equal(a.id,id);assert.equal(sim.people.length,1);assert.equal(a.targetShop.id,stores[0].id);assert.equal(a.leisure,null);
});

test('ending reading on the way cancels the cafe visit without inventing a seated reader',()=>{
  const env=setup(),{sim,visitors,advance}=env;
  assert.ok(advance(90,()=>sim.people[0]?.transport==='up'||sim.people[0]?.liftTrip?.mode==='riding'));
  const a=sim.people[0];visitors[0].reading_active=false;env.feed();
  let sat=false;assert.ok(advance(180,()=>{sat||=a.leisure==='newspaper';return !a.cafeVisit&&!a.liftTrip&&!a.transport;}));
  assert.equal(sat,false);assert.equal(sim.people.length,1);
});

test('two readers are served in turn by one barista and reserve different chairs',()=>{
  const {sim,staff,advance}=setup(2);let busyTogether=false;
  assert.ok(advance(360,()=>{
    busyTogether||=staff.orders.busy&&staff.coffee.barista.coffeeDuty;
    return sim.people.length===2&&sim.people.every(a=>a.phase==='cafe_seated');
  }),JSON.stringify(sim.people.map(a=>({phase:a.phase,x:a.x,z:a.z,goal:a.goal,visit:a.cafeVisit}))));
  assert.equal(busyTogether,false);assert.equal(new Set(sim.people.map(a=>a.seat.id)).size,2);
});

test('closing an article while seated returns the existing reader to the hall',()=>{
  const env=setup(),{sim,visitors,advance}=env;
  assert.ok(advance(240,()=>sim.people[0]?.phase==='cafe_seated'));
  const a=sim.people[0];visitors[0].reading_active=false;env.feed();
  assert.ok(advance(180,()=>!a.cafeVisit&&!a.liftTrip&&!a.transport));
  assert.equal(a.leisure,null);assert.equal(sim.people.length,1);
});

for(let variant=0;variant<6;variant++)test(`a full cafe serves six readers without reusing chairs (arrival mix ${variant})`,()=>{
  const {sim,advance,details}=setup(7,variant);
  assert.ok(advance(600,()=>sim.people.filter(a=>a.phase==='cafe_seated').length===6),details());
  assert.equal(sim.people.length,7);assert.equal(sim.people.filter(a=>a.cafeVisit).length,6);
  assert.equal(new Set(sim.people.filter(a=>a.seat).map(a=>a.seat.id)).size,6);
});

test('an order cancelled during brewing releases the same barista for the next reader',()=>{
  const env=setup(2),{sim,staff,visitors,advance}=env;
  assert.ok(advance(240,()=>staff.orders.phase==='brew'));
  const cancelled=staff.orders.customer,source=sim.people.indexOf(cancelled);
  visitors[source].reading_active=false;env.feed();
  assert.ok(advance(360,()=>sim.people.some(a=>a!==cancelled&&a.phase==='cafe_seated')&&!cancelled.cafeVisit));
  assert.equal(cancelled.coffeeHeld,null);assert.equal(staff.orders.busy,false);
});

test('a recipient leaving during handoff keeps the cup attached and releases the shared barista',()=>{
  const env=setup(2),{sim,staff,visitors,advance}=env;
  assert.ok(advance(240,()=>staff.orders.phase==='receive'));
  const a=staff.orders.customer,source=sim.people.indexOf(a),cup=a.coffeeHeld;
  assert(cup);visitors[source].reading_active=false;env.feed();advance(.1);
  assert.equal(a.coffeeAction?.handoff,undefined,'the departed customer cannot retain a frozen shared handoff');
  assert.equal(a.coffeeHeld,cup,'the already received cup stays with its recipient');
  assert.ok(advance(360,()=>sim.people.some(b=>b!==a&&b.phase==='cafe_seated')&&!a.cafeVisit));
  assert.equal(staff.orders.busy,false);
});

for(let variant=0;variant<4;variant++)test(`reception and customer orders share the barista (arrival mix ${variant})`,()=>{
  const {sim,staff,advance,details}=setup(2,variant);staff.coffee.nextAt=0;
  let overlap=false;
  assert.ok(advance(600,()=>{
    overlap||=staff.orders.busy&&staff.coffee.barista.coffeeDuty;
    return sim.people.length===2&&sim.people.every(a=>a.phase==='cafe_seated')&&staff.coffee.cycles>=1;
  }),details());
  assert.equal(overlap,false);
});
