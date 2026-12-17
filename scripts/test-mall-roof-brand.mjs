import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {roofStructure} from '../public/kaubamaja3d/atrium/mall-roof-layout.js';
import {roofLedLayout} from '../public/kaubamaja3d/atrium/roof-led-layout.js';
import {buildUpperLevel} from '../public/kaubamaja3d/atrium/mall-upper-level.js';
import {interiorPanoramaLayout} from '../public/kaubamaja3d/atrium/interior-panorama-layout.js';
import {cafeAtriumBounds} from '../public/kaubamaja3d/atrium/mall-cafe-atrium.js';
const overlap=(a,b)=>Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)>1e-7&&Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0)>1e-7;

test('exterior roof LED fits real glass apertures above the glass and below the frame caps',()=>{
 for(const count of[0,6,14,24,60]){
  const layout=makeLayout(Array.from({length:count},(_,i)=>({id:'s'+i,status:'open',products:[]}))),roof=roofStructure(layout),led=roofLedLayout(layout),cafe=cafeAtriumBounds(layout.cafe);
  assert.ok(led.height>roof.glassHeight&&led.height<roof.height+.17);
  assert.deepEqual(led.panes,roof.panes);
  for(const p of led.panes){assert.ok(!overlap(p,cafe),'LED crosses the cafe skylight');assert.ok(roof.frames.every(f=>!overlap(p,f)),'LED paints over a structural frame');}
 }
});
test('cafe windows and clerestories receive no panoramic LED, and remaining screens stay inside their glass',()=>{
 for(const count of[0,6,14,24,60]){
  const layout=makeLayout(Array.from({length:count},(_,i)=>({id:'s'+i,status:'open',products:[]}))),c=cafeAtriumBounds(layout.cafe),upper=buildUpperLevel(layout,{box(){},glassPanel(){}}),panorama=interiorPanoramaLayout(upper);
  assert.ok(upper.panes.some(p=>p.wall.raised),'fixture must contain cafe windows');
  for(const p of panorama.panes){
   const x=p.x-p.nx*.12,z=p.z-p.nz*.12;
   assert.ok(!(x>=c.x0-1e-7&&x<=c.x1+1e-7&&z>=c.z0-1e-7&&z<=c.z1+1e-7),'LED intrudes on the projecting cafe glass');
   const glass=upper.panes.find(g=>Math.abs(p.x-g.x-p.nx*.12)<1e-7&&Math.abs(p.z-g.z-p.nz*.12)<1e-7);
   assert.ok(glass&&!glass.wall.raised);assert.equal(p.y,glass.y);assert.equal(p.height,glass.height);
  }
 }
});
