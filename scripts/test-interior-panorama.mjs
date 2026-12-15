import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeBuildingLayout} from '../public/kaubamaja3d/atrium/mall-building.js';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {buildUpperLevel} from '../public/kaubamaja3d/atrium/mall-upper-level.js';
import {interiorPanoramaLayout} from '../public/kaubamaja3d/atrium/interior-panorama-layout.js';

const fixedPlan=JSON.parse(await readFile(new URL('../public/kaubamaja3d/atrium/building-plan.json',import.meta.url)));
const equal=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} differs from ${b}`);
function check(layout){
  const upper=buildUpperLevel(layout,{box(){},glassPanel(){}}),panorama=interiorPanoramaLayout(upper);
  const glassPanes=upper.panes.filter(p=>p.width>0&&p.wall.end-p.wall.start>1e-5);
  assert.equal(panorama.panes.length,glassPanes.length);
  equal(panorama.length,upper.walls.reduce((sum,w)=>sum+w.end-w.start,0));
  for(let i=0;i<panorama.edges.length;i++){
    const edge=panorama.edges[i],next=panorama.edges[(i+1)%panorama.edges.length];
    equal(edge.b.x,next.a.x);equal(edge.b.z,next.a.z);
    equal((edge.offset+edge.length)%panorama.length,next.offset);
  }
  for(let i=0;i<panorama.panes.length;i++){
    const p=panorama.panes[i],glass=glassPanes[i];
    assert.ok(p.u0>=0&&p.u1<=1&&p.u1>p.u0);
    equal((p.u1-p.u0)*panorama.length,glass.width);
    equal(p.y-p.height/2,5.565);equal(p.y+p.height/2,11.315);
    equal((p.x-glass.x)*p.nx+(p.z-glass.z)*p.nz,.12);
  }
  return panorama;
}
test('all upper windows share a continuous inward-facing panorama across concave corners',()=>{
  const result=check(makeBuildingLayout(fixedPlan,[]));assert.equal(result.panes.length,72);equal(result.length,246.6);
});
test('panorama remains closed as the joined building grows',()=>{
  for(const count of[0,6,20,60])check(makeLayout(Array.from({length:count},(_,i)=>({id:'s'+i,name:'Shop '+i,status:'open',products:[]}))));
});
