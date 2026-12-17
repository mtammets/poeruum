import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {roofStructure,roofWallDivisions,ROOF_SECTION} from '../public/kaubamaja3d/atrium/mall-roof-layout.js';
import {buildUpperLevel} from '../public/kaubamaja3d/atrium/mall-upper-level.js';

const layout=n=>makeLayout(Array.from({length:n},(_,i)=>({id:'s'+i,status:'open',products:[],product_count:i%3*10})));
const overlap=(a,b)=>Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)>1e-7&&Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0)>1e-7;
const rounded=value=>JSON.parse(JSON.stringify(value,(_,v)=>typeof v==='number'?Math.round(v*1e7)/1e7:v));

test('changing bookkeeping partitions cannot introduce another roof grid',()=>{
  const original=layout(14),shell=original.upper.shell;
  const rectangles=shell.rectangles.flatMap(r=>{
    const x=r.x0+(r.x1-r.x0)*.37,z=r.z0+(r.z1-r.z0)*.61;
    return[{x0:r.x0,x1:x,z0:r.z0,z1:z},{x0:x,x1:r.x1,z0:r.z0,z1:z},{x0:r.x0,x1:x,z0:z,z1:r.z1},{x0:x,x1:r.x1,z0:z,z1:r.z1}];
  });
  const repartitioned={...original,upper:{...original.upper,shell:{...shell,rectangles}}};
  const geometry=plan=>({frames:plan.frames,panes:plan.panes,edges:plan.edges,grid:plan.grid,atrium:plan.atrium});
  assert.deepEqual(rounded(geometry(roofStructure(repartitioned))),rounded(geometry(roofStructure(original))));
});

test('glass apertures and structural tiers never overlap, including tiny footprint steps',()=>{
  for(const n of[0,6,14,24,60]){
    const roof=roofStructure(layout(n));
    for(const [i,p]of roof.panes.entries()){
      assert.ok(p.x1>p.x0&&p.z1>p.z0);
      assert.ok(p.x0>=p.bay.x0-1e-7&&p.x1<=p.bay.x1+1e-7&&p.z0>=p.bay.z0-1e-7&&p.z1<=p.bay.z1+1e-7,'LED fragment straddles a physical bay');
      assert.ok(roof.frames.every(f=>!overlap(p,f)),'a frame covers LED/glass');
      assert.ok(roof.panes.slice(i+1).every(q=>!overlap(p,q)),'coplanar glass/LED layers overlap');
    }
    for(const [i,f]of roof.frames.entries()){
      assert.ok(f.x1>f.x0&&f.z1>f.z0);
      assert.ok(roof.frames.slice(i+1).every(g=>!overlap(f,g)),'a junction contains doubled structural solids');
    }
    const endsOnEdge=(x,z)=>roof.edges.some(e=>e.axis==='x'?Math.abs(z-e.line)<1e-7&&x>=e.start-1e-7&&x<=e.end+1e-7:Math.abs(x-e.line)<1e-7&&z>=e.start-1e-7&&z<=e.end+1e-7);
    for(const m of roof.members.filter(m=>m.kind!=='edge'))for(const along of[m.start,m.end]){
      assert.ok(endsOnEdge(m.axis==='x'?along:m.line,m.axis==='x'?m.line:along),'a roof member ends unsupported inside the roof');
    }
  }
});

test('window posts and cafe rafters use the same roof axes',()=>{
  for(const n of[0,14,24,60]){
    const l=layout(n),roof=roofStructure(l),upper=buildUpperLevel(l,{box(){},glassPanel(){}});
    for(const w of [...upper.walls,...upper.clerestory]){
      const axes=w.raised?roof.atrium[w.axis==='x'?'xAxes':'zAxes']:roof.grid[w.axis==='x'?'x':'z'];
      for(const post of roofWallDivisions(l,w).slice(1,-1))assert.ok(axes.some(a=>Math.abs(a.value-post.value)<1e-7),'window post falls between roof members');
    }
    const a=roof.atrium;
    for(const axis of a.xAxes.slice(1,-1))assert.ok(roof.grid.x.some(p=>Math.abs(p.value-axis.value)<1e-7),'cafe rafter misses its flat-roof junction');
    const frontHeader=roof.members.filter(m=>m.kind==='edge'&&m.axis==='x'&&Math.abs(m.line-a.z1)<1e-7&&m.start<=a.x0&&m.end>=a.x1);
    assert.equal(frontHeader.length,1,'cafe and flat roof need one shared eaves header');
    for(let x=a.x0;x<=a.x1;x+=.05)assert.ok(roof.frames.some(f=>f.x0<=x+1e-7&&f.x1>=x-1e-7&&f.z0<=a.z1+1e-7&&f.z1>=a.z1-1e-7),'shared eaves header has a gap');
    assert.ok(ROOF_SECTION.primaryDepth>ROOF_SECTION.secondaryDepth*2);
  }
});
