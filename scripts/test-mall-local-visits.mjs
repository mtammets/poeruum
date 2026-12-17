import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createLocalMallVisitProjector,createMallLiveService,serveMallLive} from '../shared/mall-live-server.mjs';
import {LivePopulation} from '../public/kaubamaja3d/atrium/live-population.js';
import {MallSimulation} from '../public/kaubamaja3d/atrium/mall-simulation.js';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';

const instant=Date.parse('2026-12-16T18:00:00Z'),stamp=ms=>new Date(ms).toISOString();
const shops=[{id:'shop',status:'open',name:'Pood',products:[{id:'cup',name:'Tass'},{id:'vase',name:'Vaas'}]}];
const visit=(id,store=null,product=null,now=instant)=>({id,active:true,store_id:store,product_id:product,
 entered_at:stamp(instant),activity_at:stamp(now),seen_at:stamp(now),device_type:'mobile'});
const scene=(visitors,now=instant)=>({server_time:stamp(now),stores:shops,visitors,events:[]});

test('local visits keep one anonymous identity from arrival through two product views',()=>{
 const project=createLocalMallVisitProjector(),population=new LivePopulation(),allowed=new Set(['shop']);
 const arrival=project(scene([visit('source-person')]),instant);
 const id=arrival.visitors[0].id;
 assert.match(id,/^local-visit:[a-f0-9]{24}$/);assert.ok(!JSON.stringify(arrival).includes('source-person'));
 population.update(arrival,instant,allowed);
 assert.equal(population.visitors(instant)[0].store_id,null);
 for(const [index,product]of['cup','vase'].entries()){
  const now=instant+2000*(index+1),snapshot=project(scene([visit('source-person','shop',product,now)],now),now);
  population.update(snapshot,now,allowed);const rows=population.visitors(now).filter(v=>v.active);
  assert.equal(rows.length,1);assert.equal(rows[0].id,id);assert.equal(rows[0].product_id,product);
  assert.equal(rows[0].entered_at,stamp(instant));assert.equal(rows[0].device_type,'mobile');
 }
 assert.notEqual(createLocalMallVisitProjector()(scene([visit('source-person')]),instant).visitors[0].id,id);
});

test('equal shop counts do not swap visitors or lose a changed product',()=>{
 const project=createLocalMallVisitProjector(),population=new LivePopulation(),allowed=new Set(['shop']);
 population.update(project(scene([visit('a','shop','cup'),visit('b','shop','vase')]),instant),instant,allowed);
 const first=population.visitors(instant),later=instant+2000;
 population.update(project(scene([visit('b','shop','cup',later),visit('a','shop','vase',later)],later),later),later,allowed);
 const current=new Map(population.visitors(later).map(v=>[v.id,v]));
 assert.equal(current.get(first[0].id).product_id,'vase');assert.equal(current.get(first[1].id).product_id,'cup');
 population.update(project(scene([visit('a','shop','vase',later+2000)],later+2000),later+2000),later+2000,allowed);
 assert.equal(population.visitors(later+2000).find(v=>v.id===first[1].id).active,false);
});

test('local projection excludes source identities, support, unpublished products and stale visitors',()=>{
 const project=createLocalMallVisitProjector(),raw=scene([
  visit('public','shop','hidden-product'),{...visit('support'),support_active:true},
  visit('expired',null,null,instant-76000),visit('draft','private-shop'),
 ]);
 raw.stores=[...shops,{id:'private-shop',status:'construction',name:'Private name'}];
 const result=project(raw,instant);
 assert.equal(result.visitors.length,1);assert.equal(result.visitors[0].product_id,null);
 assert.ok(!JSON.stringify(result).includes('hidden-product'));assert.ok(!JSON.stringify(result).includes('private-shop'));
 assert.equal(project(null,instant).state,'unavailable');assert.deepEqual(project(null,instant).visitors,[]);
 assert.equal(project(scene(Array.from({length:50},(_,i)=>visit('visitor-'+i))),instant).visitors.length,24);
});

test('offline and missing local visitors retire without unbounded history',()=>{
 const project=createLocalMallVisitProjector(),population=new LivePopulation(),allowed=new Set(['shop']);
 for(let i=0;i<100;i++){
  const now=instant+i*2000;
  population.update(project(scene([visit('source-'+i,null,null,now)],now),now),now,allowed);
 }
 assert.equal(population.count,1);assert.ok(population.rows.length<=49);
 assert.ok(population.visitors(instant+240000).every(v=>!v.active));assert.equal(population.live,false);
});

test('local HTTP snapshots refresh promptly, coalesce requests and cannot be shared-cache entries',async()=>{
 let now=instant,reads=0,product='cup';
 const service=createMallLiveService({localVisits:true,now:()=>now,readScene:async()=>{
  reads++;return scene([visit('source','shop',product,now)],now);
 }});
 const server=createServer((req,res)=>{void serveMallLive(req,res,service);});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const url=`http://127.0.0.1:${server.address().port}/api/mall/live`,response=await fetch(url),first=await response.json();
  assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(first.visitors[0].product_id,'cup');
  product='vase';now+=1499;await service.get();assert.equal(reads,1);
  now++;const results=await Promise.all(Array.from({length:100},()=>service.get()));
  assert.equal(reads,2);assert.ok(results.every(x=>x.visitors[0].product_id==='vase'));
  assert.equal(results[0].visitors[0].id,first.visitors[0].id);
 }finally{server.close();await once(server,'close');}
});

test('the actual simulation walks the same actor to each selected product picture',()=>{
 const project=createLocalMallVisitProjector(),population=new LivePopulation(),layout=makeLayout(shops),simulation=new MallSimulation(layout);
 const allowed=new Set(['shop']);let now=instant;
 const feed=product=>{
  const raw=scene([visit('source-person',product?'shop':null,product,now)],now);
  population.update(project(raw,now),now,allowed);
  simulation.observe({server_time:stamp(now),stores:layout.shops,events:[],visitors:population.visitors(now)});
 };
 const advance=seconds=>{for(let i=0;i<seconds*30;i++){now+=1000/30;simulation.advance(1/30,now);}};
 feed(null);advance(1);const id=simulation.people[0].id;
 for(const product of['cup','vase']){
  feed(product);
  let arrived=false;
  for(let second=0;second<70&&!arrived;second++){
   advance(1);if(second%10===0)feed(product);
   const actor=simulation.actors.get(id);arrived=actor.phase==='in_store'&&actor.focusProduct?.product.id===product;
  }
  assert.ok(arrived,`Actor reached ${product}`);assert.equal(simulation.people.length,1);
  const actor=simulation.actors.get(id),spot=layout.shops[0].gallery.find(f=>f.product.id===product).spot;
  assert.ok(Math.hypot(actor.x-spot.x,actor.z-spot.z)<.25);
 }
});
