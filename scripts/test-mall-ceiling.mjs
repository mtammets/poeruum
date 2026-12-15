import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeBuildingLayout} from '../public/kaubamaja3d/atrium/mall-building.js';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {ceilingLayout} from '../public/kaubamaja3d/atrium/mall-ceiling-layout.js';
import {buildMallRoof} from '../public/kaubamaja3d/atrium/mall-upper-architecture.js';

const fixedPlan=JSON.parse(await readFile(new URL('../public/kaubamaja3d/atrium/building-plan.json',import.meta.url)));
const contains=(r,x,z)=>x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1;
function check(layout){
  const plan=ceilingLayout(layout),shell=layout.upper.shell.rectangles,all=[...shell,...plan.rectangles];
  const xs=[...new Set(all.flatMap(r=>[r.x0,r.x1]))].sort((a,b)=>a-b),zs=[...new Set(all.flatMap(r=>[r.z0,r.z1]))].sort((a,b)=>a-b);
  let area=0;
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
    const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2,inside=shell.some(r=>contains(r,x,z));
    assert.equal(plan.rectangles.filter(r=>contains(r,x,z)).length,Number(inside),`Ceiling gap, overlap or exterior extension at ${x}, ${z}`);
    if(inside)area+=(xs[i+1]-xs[i])*(zs[j+1]-zs[j]);
  }
  assert.ok(Math.abs(area-plan.area)<1e-6);
  const panels=[],solids=[];
  const roof=buildMallRoof(layout,{box(...args){solids.push(args);},glassPanel(...args){panels.push(args);}});
  assert.equal(roof.opaque.length,0,'No opaque backing may block the transparent LED');
  assert.deepEqual(roof.skylights,plan.rectangles,'Every LED area has a glazed roof');
  assert.ok(panels.length>0);
  for(const [x,y,z,w,h,angle,kind,rotation] of panels){
    assert.ok(y>plan.height,'Glass must sit above the LED, without coplanar faces');
    assert.ok(plan.rectangles.some(r=>contains(r,x,z)));
    assert.ok(w>0&&h>0);assert.equal(angle,0);assert.equal(kind,'upper');assert.equal(rotation,Math.PI/2);
  }
  assert.ok(solids.every(b=>b[6]==='ink'),'Only the existing dark roof frame remains');
}
test('LED ceiling covers the actual mall, including every joined wing, exactly once',()=>check(makeBuildingLayout(fixedPlan,[])));
test('ceiling coverage remains complete when the building grows',()=>{
  for(const count of[0,6,20,60])check(makeLayout(Array.from({length:count},(_,i)=>({id:'s'+i,name:'Shop '+i,status:'open',products:[]}))));
});
