import test from 'node:test';
import assert from 'node:assert/strict';
import {totemMotion,TOTEM_CAMPAIGNS,TOTEM_ADDRESS,TOTEM_BRAND} from '../public/kaubamaja3d/atrium/totem-campaign.js';

test('both house messages stay fully legible for almost six seconds of each seven-second slot',()=>{
 for(let t=0;t<28;t+=.01){
  const m=totemMotion(t),local=t%7;
  assert.ok(m.index===0||m.index===1);
  assert.ok(m.visibility>=0&&m.visibility<=1&&m.reveal>=0&&m.reveal<=1);
  if(local>=.65&&local<=6.55){assert.equal(m.visibility,1);assert.equal(m.offset,0);}
 }
 assert.deepEqual(TOTEM_CAMPAIGNS.map(c=>c.lines.join(' ')),['RUUM ON SINU','AVA OMA']);
 assert.equal(TOTEM_ADDRESS,'POERUUM.EE');assert.equal(TOTEM_BRAND.green,'#265f43');assert.equal(TOTEM_BRAND.yellow,'#e5f25a');
});
test('slot boundaries switch only after outgoing lettering is gone; reduced motion retains complete messages',()=>{
 for(const boundary of[7,14,21,28]){
  assert.ok(totemMotion(boundary-.00001).visibility<.0001);
  assert.ok(totemMotion(boundary+.00001).visibility<.0001);
  assert.equal(totemMotion(boundary+.00001).index,1-totemMotion(boundary-.00001).index);
 }
 for(const t of[-1,0,.2,6.9,7,9,Number.NaN,Infinity]){
  const m=totemMotion(t,true);assert.equal(m.visibility,1);assert.equal(m.offset,0);assert.equal(m.reveal,1);assert.equal(m.panel,0);assert.equal(m.transitioning,false);
 }
});
