import assert from 'node:assert/strict';
import {test} from 'node:test';
import {backgroundKey,cameraViewKey,cinemaKey} from '../public/kaubamaja3d/atrium/mall-camera-view.js';
import {overviewShot} from '../public/kaubamaja3d/atrium/mall-scenery.js';
import {cinematicShot,cinemaSources} from '../public/kaubamaja3d/atrium/mall-cinema.js';

test('fullscreen overview cannot reuse an embedded lens under the same shot name',()=>{
  const embedded=overviewShot({},2.5),fullscreen=overviewShot({},1.6);
  assert.equal(embedded.id,fullscreen.id);
  assert.notEqual(embedded.fov,fullscreen.fov);
  assert.notEqual(backgroundKey(embedded),backgroundKey(fullscreen));
  assert.notEqual(cameraViewKey(embedded,1.6),cameraViewKey(fullscreen,1.6));
});

test('camera pose, projection, aspect and exterior roof visibility are part of view identity',()=>{
  const base=overviewShot({},1.6);
  for(const delta of[{x:1},{height:5},{z:-6},{offset:[8.8,5.2,14.2]},{fov:60},{space:'exterior'},{perspective:false,width:28}]){
    assert.notEqual(backgroundKey(base),backgroundKey({...base,...delta}));
  }
  assert.notEqual(cameraViewKey(base,1.6),cameraViewKey(base,2.5));
  assert.notEqual(backgroundKey({...base,perspective:false,width:28}),backgroundKey({...base,perspective:false,width:30}));
});

test('crop moves and fallback cuts still share their actual source photograph',()=>{
  const base=overviewShot({},1.6),bridge={...base,id:'scenery:bridge:1',sourceId:base.id,sourceShot:base,motion:{zoom:1.08,seconds:6}};
  assert.equal(backgroundKey(base),backgroundKey(bridge));
  assert.equal(backgroundKey(base),backgroundKey({...base,motion:{zoom:1.12,pan:[[0,0],[.01,0],[0,.01]]}}));
});

const drone=()=>cinematicShot({id:'alignment',eye:[2,9,8],to:[1,9,6],aim:[-8,4,-12],fov:64,duration:8},1.6);
test('changed cinema lenses and paths cannot reuse old anchor images or geometry',()=>{
  const base=drone();
  for(const altered of[{...base,fov:48},{...base,cinema:{...base.cinema,eyes:[[3,9,8],[2,9,6]]}}]){
    assert.notEqual(cinemaKey(base),cinemaKey(altered));
    assert.notDeepEqual(cinemaSources(base).map(backgroundKey),cinemaSources(altered).map(backgroundKey));
  }
});

test('reversed cinematic passes retain reusable geometry and source photographs',()=>{
  const base=drone(),reverse={...base,id:base.id+':pass:1',cinema:{...base.cinema,sourceId:base.id,reverse:true}};
  assert.equal(cinemaKey(base),cinemaKey(reverse));
  assert.deepEqual(cinemaSources(base).map(backgroundKey),cinemaSources(reverse).map(backgroundKey));
});
