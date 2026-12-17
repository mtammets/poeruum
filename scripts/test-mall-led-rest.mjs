import test from 'node:test';
import assert from 'node:assert/strict';
import {createLedRest,LED_REST_TIMING} from '../public/kaubamaja3d/atrium/mall-led-rest.js';

function advance(clock,seconds,options){
  const frames=Math.round(seconds*100);
  for(let i=0;i<frames;i++)clock.update(.01,options);
}

test('a rest starts only after the actual complete panorama cycle',()=>{
  const clock=createLedRest();advance(clock,500);
  assert.equal(clock.state.phase,'playing');assert.equal(clock.state.cycles,0);
  assert.equal(clock.displayLevel.value,1);assert.equal(clock.canPlay,true);
  assert.equal(clock.completeCycle(),true);assert.equal(clock.state.phase,'fade-out');
  assert.equal(clock.canPlay,false);assert.equal(clock.state.cycles,1);
  assert.equal(clock.completeCycle(),false);assert.equal(clock.state.cycles,1);
  clock.dispose();
});

test('the last frame fades away before 30 clear seconds, followed by a smooth return',()=>{
  const clock=createLedRest();clock.completeCycle();
  let previous=1;
  for(let i=0;i<LED_REST_TIMING.fade*100;i++){
    clock.update(.01);assert.ok(clock.displayLevel.value<=previous);
    assert.ok(previous-clock.displayLevel.value<=1.875*.01/LED_REST_TIMING.fade+1e-9);previous=clock.displayLevel.value;
  }
  clock.update(.01);assert.equal(clock.state.phase,'quiet');assert.equal(clock.displayLevel.value,0);
  advance(clock,LED_REST_TIMING.quiet-.02);assert.equal(clock.state.phase,'quiet');assert.equal(clock.canPlay,false);
  advance(clock,.03);assert.equal(clock.state.phase,'fade-in');assert.equal(clock.canPlay,true);
  previous=0;
  for(let i=0;i<LED_REST_TIMING.fade*100;i++){
    clock.update(.01);assert.ok(clock.displayLevel.value>=previous);
    assert.ok(clock.displayLevel.value-previous<=1.875*.01/LED_REST_TIMING.fadeIn+1e-9);previous=clock.displayLevel.value;
  }
  assert.equal(clock.state.phase,'playing');assert.equal(clock.displayLevel.value,1);
  advance(clock,200);assert.equal(clock.state.phase,'playing');
  assert.equal(clock.completeCycle(),true);assert.equal(clock.state.cycles,2);clock.dispose();
});

test('outside shots, hidden pages and paused playback preserve the entire interior rest',()=>{
  const clock=createLedRest();clock.completeCycle();advance(clock,6);
  const before=clock.state;
  advance(clock,90,{interior:false});assert.deepEqual(clock.state,before);
  advance(clock,90,{hidden:true});assert.deepEqual(clock.state,before);
  clock.setPlayback(false);advance(clock,90);assert.equal(clock.state.elapsed,before.elapsed);
  clock.setPlayback(true);clock.update(.1);assert.ok(clock.state.elapsed>before.elapsed);
  const time=clock.state.seconds;clock.update(300);assert.ok(clock.state.seconds-time<=.16000001);
  clock.update(NaN);clock.update(-2);assert.ok(Number.isFinite(clock.state.level));clock.dispose();
});

test('reduced motion freezes a transition and releases its preference listener on disposal',()=>{
  const listeners=new Set(),preference={matches:false,addEventListener(_,fn){listeners.add(fn);},removeEventListener(_,fn){listeners.delete(fn);}};
  const clock=createLedRest({preference});clock.completeCycle();advance(clock,2);
  const before=clock.state;preference.matches=true;for(const listener of listeners)listener();
  assert.equal(clock.needsFrame,true);advance(clock,50);assert.equal(clock.displayLevel.value,before.level);
  assert.equal(clock.state.elapsed,before.elapsed);assert.equal(clock.needsFrame,false);
  preference.matches=false;for(const listener of listeners)listener();clock.update(.1);
  assert.ok(clock.displayLevel.value<before.level);clock.dispose();assert.equal(listeners.size,0);
});
