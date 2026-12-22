import assert from 'node:assert/strict';
import {test} from 'node:test';
import plan from '../public/kaubamaja3d/atrium/building-plan.json' with {type:'json'};
import {makeBuildingLayout} from '../public/kaubamaja3d/atrium/mall-building.js';
import {prepareNavigation,prepareNavigationAsync,route} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {prepareUpperNavigation,prepareUpperNavigationAsync,upperRoute} from '../public/kaubamaja3d/atrium/mall-upper-layout.js';

test('cooperative preparation yields to the browser and preserves ground and upper-floor routes',async()=>{
  const synchronous=makeBuildingLayout(plan,[]),cooperative=makeBuildingLayout(plan,[]);
  prepareNavigation(synchronous);prepareUpperNavigation(synchronous.upper);
  let yields=0;
  const yieldControl=async()=>{yields++;await new Promise(resolve=>setImmediate(resolve));};
  await prepareNavigationAsync(cooperative,undefined,undefined,yieldControl);
  await prepareUpperNavigationAsync(cooperative.upper,yieldControl);
  assert.ok(yields>0,'Navigation preparation must release the main thread');
  for(const radius of [.56,.64])for(const goal of [{x:0,z:-22},{x:30,z:0},{x:-30,z:0},...synchronous.info.places]){
    const from={x:0,z:7,radius},expected=route(synchronous,from,goal);
    assert.ok(expected.length);assert.deepEqual(route(cooperative,from,goal),expected);
  }
  for(const goal of synchronous.upper.stops){
    const expected=upperRoute(synchronous.upper,synchronous.upper.handoff,goal);
    assert.ok(expected.length);assert.deepEqual(upperRoute(cooperative.upper,cooperative.upper.handoff,goal),expected);
  }
  const previous=yields;await prepareNavigationAsync(cooperative,undefined,undefined,yieldControl);
  await prepareUpperNavigationAsync(cooperative.upper,yieldControl);assert.equal(yields,previous,'Reuse completed preparation');
});
