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
  const plan=ceilingLayout(layout),shell=layout.upper.shell.rectangles;
  const panels=[],solids=[];
  const roof=buildMallRoof(layout,{box(...args){solids.push(args);},glassPanel(...args){panels.push(args);}});
  const all=[...shell,...plan.rectangles,roof.atrium];
  const xs=[...new Set(all.flatMap(r=>[r.x0,r.x1]))].sort((a,b)=>a-b),zs=[...new Set(all.flatMap(r=>[r.z0,r.z1]))].sort((a,b)=>a-b);
  let area=0;
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
    const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2,inside=shell.some(r=>contains(r,x,z))&&!contains(roof.atrium,x,z);
    assert.equal(plan.rectangles.filter(r=>contains(r,x,z)).length,Number(inside),`Ceiling gap, overlap or exterior extension at ${x}, ${z}`);
    if(inside)area+=(xs[i+1]-xs[i])*(zs[j+1]-zs[j]);
  }
  assert.ok(Math.abs(area-plan.area)<1e-6);
  assert.equal(roof.opaque.length,0,'No opaque backing may block the transparent LED');
  assert.deepEqual(roof.skylights,plan.rectangles,'Every LED area has a glazed roof');
  const lowerPanels=panels.filter(p=>Math.abs(p[7]-Math.PI/2)<.0001);
  assert.equal(lowerPanels.length,plan.panes.length,'LED and lower glass use exactly the same panes');
  assert.equal(panels.length-lowerPanels.length,(roof.atrium.xAxes.length-1)*3,'The sloping cafe roof follows the shared rafter axes and stays clear glass');
  assert.ok(plan.height>roof.frameBottom+.01,'Roof frames must sit below the LED and occlude it');
  for(const [index,[x,y,z,w,h,angle,kind,rotation]] of lowerPanels.entries()){
    assert.ok(y>plan.height,'Glass must sit above the LED, without coplanar faces');
    assert.ok(plan.rectangles.some(r=>contains(r,x,z)));
    assert.ok(w>0&&h>0);assert.equal(angle,0);assert.equal(kind,'upper');assert.equal(rotation,Math.PI/2);
    const pane=plan.panes[index];
    assert.ok(Math.abs((pane.x1-pane.x0)-w)<1e-8&&Math.abs((pane.z1-pane.z0)-h)<1e-8);
    for(const [bx,by,bz,bw,bh,bd] of solids){
      if(plan.height<=by-bh/2||plan.height>=by+bh/2)continue;
      const overlapX=Math.min(pane.x1,bx+bw/2)-Math.max(pane.x0,bx-bw/2);
      const overlapZ=Math.min(pane.z1,bz+bd/2)-Math.max(pane.z0,bz-bd/2);
      assert.ok(overlapX<1e-8||overlapZ<1e-8,'An LED pane must never cover a roof mullion');
    }
  }
  assert.ok(solids.every(b=>b[6]==='ink'||b[6]==='brass'),'Roof frames follow the existing dark metal and brass palette');
}
test('LED ceiling covers the lower roof exactly once and leaves the cafe skylight open',()=>check(makeBuildingLayout(fixedPlan,[])));
test('ceiling coverage remains complete when the building grows',()=>{
  for(const count of[0,6,20,60])check(makeLayout(Array.from({length:count},(_,i)=>({id:'s'+i,name:'Shop '+i,status:'open',products:[]}))));
});

test('ceiling programme includes architectural surfaces, skies and real transparent pauses without hard cuts',async()=>{
  const {ceilingFrame,CEILING_CYCLE}=await import('../public/kaubamaja3d/atrium/mall-ceiling-program.js');
  const seen=new Set(),holds=new Set();let previous=ceilingFrame(0);
  for(let t=0;t<=CEILING_CYCLE;t+=1/30){
    const frame=ceilingFrame(t);seen.add(frame.scene);if(frame.level===1)holds.add(frame.scene);
    assert.ok(frame.level>=0&&frame.level<=1);assert.ok(Math.abs(frame.level-previous.level)<.012,'Transition must not flash');
    if(frame.scene!==previous.scene)assert.ok(frame.level<.001&&previous.level<.001,'Scene changes happen while the LED is clear');
    if(frame.scene==='off')assert.equal(frame.level,0);
    previous=frame;
  }
  assert.deepEqual([...seen].sort(),['coffers','off','sky','sunset','wood']);assert.deepEqual([...holds].sort(),['coffers','sky','sunset','wood']);
  assert.deepEqual(ceilingFrame(0),ceilingFrame(CEILING_CYCLE));
});
test('overhead snow remains above the glass through its entire falling cycle',async()=>{
  const {makeNordicLandscape,snowPosition}=await import('../public/kaubamaja3d/atrium/mall-landscape-layout.js');
  const layout=makeBuildingLayout(fixedPlan,[]),{snow}=makeNordicLandscape(layout);
  const {UPPER_TOP}=await import('../public/kaubamaja3d/atrium/mall-upper-level.js');
  assert.ok(snow.overhead.length>100&&snow.overhead.length<=600);
  for(const flake of snow.overhead)for(let time=0;time<240;time+=5){const p=snowPosition(snow,flake,time);assert.ok(p.y>UPPER_TOP+.34&&p.y<=snow.top,'Outdoor flakes stay above the glass and the highest perimeter frame');}
});
