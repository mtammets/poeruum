import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {buildUpperLevel} from '../public/kaubamaja3d/atrium/mall-upper-level.js';
import {exteriorGlassLayout} from '../public/kaubamaja3d/atrium/exterior-glass-layout.js';
import {cafeGlassLedLayout} from '../public/kaubamaja3d/atrium/cafe-glass-led-layout.js';

test('every upper window receives one outward glass surface, without covering frames or changing the cafe',()=>{
 for(const count of[0,6,14,24,60]){
  const layout=makeLayout(Array.from({length:count},(_,i)=>({id:'s'+i,status:'open',products:[]})));
  layout.upperLevel=buildUpperLevel(layout,{box(){},glassPanel(){}});
  const plan=exteriorGlassLayout(layout),windows=plan.panes.filter(p=>p.kind==='window');
  assert.equal(windows.length,layout.upperLevel.panes.length);
  assert.deepEqual(plan.panes.filter(p=>p.cafe),cafeGlassLedLayout(layout).panes);
  for(const [i,p]of windows.entries()){
   const source=layout.upperLevel.panes[i],points=p.points.map(point=>point.map((v,j)=>v-p.normal[j]*plan.offset));
   assert.equal(p.cafe,!!source.wall.raised);assert.deepEqual(p.normal,[-source.wall.nx,0,-source.wall.nz]);
   if(source.points){for(let k=0;k<4;k++)for(let j=0;j<3;j++)assert.ok(Math.abs(points[k][j]-source.points[k][j])<1e-8);continue;}
   const along=source.wall.axis==='x'?0:2,across=along===0?2:0;
   assert.ok(points.every(point=>Math.abs(point[across]-(across===0?source.x:source.z))<1e-8));
   assert.ok(Math.abs(Math.max(...points.map(p=>p[along]))-Math.min(...points.map(p=>p[along]))-source.width)<1e-8);
   assert.ok(Math.abs(Math.max(...points.map(p=>p[1]))-Math.min(...points.map(p=>p[1]))-source.height)<1e-8);
   for(let j=0;j<6;j+=3){
    const [a,b,c]=p.indices.slice(j,j+3).map(k=>p.points[k]),u=b.map((v,k)=>v-a[k]),v=c.map((n,k)=>n-a[k]);
    const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    assert.ok(cross.reduce((n,value,k)=>n+value*p.normal[k],0)>0,'upper glass faces inward');
   }
  }
 }
});
