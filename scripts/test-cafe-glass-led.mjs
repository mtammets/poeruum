import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {buildUpperLevel} from '../public/kaubamaja3d/atrium/mall-upper-level.js';
import {roofStructure} from '../public/kaubamaja3d/atrium/mall-roof-layout.js';
import {cafeGlassLedLayout} from '../public/kaubamaja3d/atrium/cafe-glass-led-layout.js';
const subtract=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

test('cafe glass image fits actual tapered windows and pitched roof and faces outwards',()=>{
 for(const count of[0,6,14,24,60]){
  const layout=makeLayout(Array.from({length:count},(_,i)=>({id:'s'+i,status:'open',products:[]}))),roof=roofStructure(layout);
  layout.upperLevel=buildUpperLevel(layout,{box(){},glassPanel(){}});
  const windows=layout.upperLevel.panes.filter(p=>p.wall.raised),plan=cafeGlassLedLayout(layout);
  assert.equal(plan.panes.filter(p=>p.kind==='window').length,windows.length);
  assert.equal(plan.panes.filter(p=>p.kind==='roof').length,roof.atrium.panes.length);
  for(const [i,p]of plan.panes.entries()){
   assert.ok(p.points.flat().every(Number.isFinite));assert.ok(Math.abs(Math.hypot(...p.normal)-1)<1e-8);
   for(let j=0;j<6;j+=3){
    const [a,b,c]=p.indices.slice(j,j+3).map(k=>p.points[k]),n=cross(subtract(b,a),subtract(c,a));
    assert.ok(n.reduce((sum,v,k)=>sum+v*p.normal[k],0)>=-1e-8,'triangle faces into the cafe');
   }
   if(p.kind==='roof'){assert.ok(p.normal[1]>0&&p.normal[2]>0);continue;}
   const source=windows[i];assert.deepEqual(p.normal,[-source.wall.nx,0,-source.wall.nz]);
   const points=p.points.map(point=>point.map((v,j)=>v-p.normal[j]*plan.offset));
   if(source.points)for(let k=0;k<4;k++)for(let j=0;j<3;j++)assert.ok(Math.abs(points[k][j]-source.points[k][j])<1e-8);
   else{
    const axis=source.wall.axis==='x'?0:2,across=axis===0?2:0;
    assert.ok(points.every(point=>Math.abs(point[across]-(across===0?source.x:source.z))<1e-8));
    assert.ok(Math.abs(Math.max(...points.map(p=>p[axis]))-Math.min(...points.map(p=>p[axis]))-source.width)<1e-8);
    assert.ok(Math.abs(Math.max(...points.map(p=>p[1]))-Math.min(...points.map(p=>p[1]))-source.height)<1e-8);
   }
  }
 }
});
