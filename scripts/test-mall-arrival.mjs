import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLayout,walkable} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {MallSimulation} from '../public/kaubamaja3d/atrium/mall-simulation.js';
import {initBrowsing,foyerPoint,browsingGaze} from '../public/kaubamaja3d/atrium/mall-browsing.js';
import {browsingWalkable} from '../public/kaubamaja3d/atrium/mall-leisure.js';

const stores=Array.from({length:14},(_,i)=>({id:'s'+i,name:'Shop '+i,status:'open',products:[{id:'p'+i,name:'Product '+i}]}));
const layout=makeLayout(stores),stamp=new Date(0).toISOString(),dt=1/30;
function feed(sim,id,store=null,product=null){
  sim.observe({server_time:stamp,stores,events:[],visitors:[{id,store_id:store,product_id:product,entered_at:stamp,activity_at:stamp,seen_at:stamp}]});
}
function until(sim,condition,seconds=70){
  for(let i=0;i<seconds/dt;i++){sim.advance(dt,0);if(condition())return;}
  assert.fail('Visitor did not reach the expected state within '+seconds+' seconds');
}
function visitor(id='arrival-test',store=null,product=null){
  const moments=[],sim=new MallSimulation(layout,e=>moments.push(e.type));feed(sim,id,store,product);sim.advance(dt,0);
  return{sim,a:sim.people[0],moments};
}

test('a known shop and artwork override the orientation preference and are reached directly',()=>{
  const {sim,a,moments}=visitor('direct-arrival','s0','p0');a.browseProfile.orientOnArrival=true;
  const phases=new Set();let handoff;
  until(sim,()=>{
    phases.add(a.phase);if(a.phase==='to_shop'&&!handoff)handoff={moving:a.moving,speed:a.walkVelocity};
    return a.phase==='in_store';
  });
  assert.ok(!phases.has('foyer')&&!phases.has('welcome'),'no detour or compulsory welcome stop');
  assert.ok(handoff.moving&&handoff.speed>1,'route handoff keeps the visitor walking');
  assert.equal(a.focusProduct.product.id,'p0');
  assert.ok(Math.hypot(a.x-a.focusProduct.spot.x,a.z-a.focusProduct.spot.z)<.1);
  assert.ok(moments.includes('arrival')&&moments.includes('enter_shop')&&moments.includes('inspect'));
});

test('most curious visitors keep walking, with a minority choosing a brief orientation',()=>{
  let orienting=0;
  for(let i=0;i<200;i++){const a={id:'arrival-'+i,seed:i};initBrowsing(a,0);orienting+=Number(a.browseProfile.orientOnArrival);}
  assert.ok(orienting>=25&&orienting<=55,'orientation belongs to a minority, roughly one fifth');
  const {sim,a}=visitor();a.browseProfile.orientOnArrival=false;
  until(sim,()=>a.phase!=='entering');
  assert.equal(a.phase,'looking');assert.ok(a.moving&&a.walkVelocity>1);
  assert.ok(a.goal.kind&&a.lookAt,'walking has a real destination and something to look at');
  const gaze=browsingGaze(a,sim.time);
  assert.ok(gaze&&Math.abs(gaze.yaw)>.001,'looks around while walking');
  assert.equal(a.browseAttention,null,'no arrival pause scheduled');
});

test('optional orientation happens away from the door and lasts only briefly',()=>{
  const {sim,a}=visitor();a.browseProfile.orientOnArrival=true;
  until(sim,()=>a.phase==='foyer');
  assert.ok(Math.abs(a.goal.x)>=4&&a.goal.z<=6.4);assert.ok(browsingWalkable(layout,a.goal.x,a.goal.z));
  until(sim,()=>a.phase==='welcome');
  const started=sim.time,duration=a.waitUntil-started;
  assert.ok(duration>=.7&&duration<=2);assert.equal(a.browseAttention.mode,'orient');
  assert.ok(browsingGaze(a,started+.4));
  assert.ok(Math.abs(a.x)>=3.9&&a.z<=6.5,'does not stop in the entrance lane');
  until(sim,()=>a.phase!=='welcome',3);
  assert.equal(a.phase,'looking');assert.ok(sim.time-started<=2.1);assert.ok(a.moving);
});

test('a newly selected shop interrupts both the orientation approach and its pause',()=>{
  for(const phase of['foyer','welcome']){
    const {sim,a}=visitor();a.browseProfile.orientOnArrival=true;
    until(sim,()=>a.phase===phase);
    feed(sim,a.id,'s0','p0');
    assert.equal(a.phase,'to_shop');assert.equal(a.focusProduct.product.id,'p0');assert.equal(a.browseAttention,null);
    until(sim,()=>a.phase==='in_store');
  }
});

test('occupied orientation places are skipped instead of forcing a pause in the passage',()=>{
  const {sim,a}=visitor();a.browseProfile.orientOnArrival=true;a.x=-.68;a.z=8.3;
  const blockers=[];
  for(const side of[-1,1])for(let x=3.5;x<=7;x+=1)for(let z=4;z<=7;z+=1)blockers.push({id:'block-'+side+'-'+x+'-'+z,x:side*x,z,radius:.56});
  assert.equal(foyerPoint(layout,a,blockers),null);
  sim.arrive(a,blockers);
  assert.equal(a.phase,'looking');assert.ok(a.path.length);assert.equal(a.browseAttention,null);
  const point=foyerPoint(layout,a,blockers.map(b=>({...b,floorHeight:5.85})));
  assert.ok(point,'people upstairs do not occupy a ground-floor orientation place');
  for(let i=0;i<100;i++){
    const p=foyerPoint(layout,a,[]);
    if(p)assert.ok(layout.cafe.escalators.every(e=>Math.hypot(p.x-e.lower.x,p.z-e.lower.z)>=1.8),'escalator entrances also stay clear');
  }
});

test('mixed arrivals pass through the entrance without overlapping people or walls',()=>{
  const sim=new MallSimulation(layout),ids=Array.from({length:8},(_,i)=>'web-live:'+i),phases=new Map();let separated=Infinity;
  sim.observe({server_time:stamp,stores,events:[],visitors:ids.map((id,i)=>({id,store_id:i===0?'s0':null,product_id:i===0?'p0':null,entered_at:stamp,activity_at:stamp,seen_at:stamp}))});
  for(let frame=0;frame<60/dt;frame++){
    sim.advance(dt,0);
    for(const a of sim.people){
      if(!phases.has(a.id))phases.set(a.id,new Set());phases.get(a.id).add(a.phase);
      assert.ok(walkable(layout,a.x,a.z,a.radius),'visitor stays in walkable space');
      for(const b of sim.people)if(a!==b)separated=Math.min(separated,Math.hypot(a.x-b.x,a.z-b.z)-a.radius-b.radius);
    }
  }
  assert.equal(sim.people.length,8);assert.ok(separated>=.044,'body clearance is preserved');
  assert.ok(!phases.get(ids[0]).has('foyer'));assert.ok(!phases.get(ids[0]).has('welcome'));
  assert.ok([...phases.values()].filter(p=>p.has('welcome')).length<=3,'most arrivals continue straight through');
  assert.ok(sim.people.every(a=>a.phase!=='entering'&&a.phase!=='foyer'&&a.phase!=='welcome'),'all visitors leave the entrance');
});
