import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {INTERIOR_SHOW_SECONDS,INTERIOR_SHOW_VERSION,interiorShowFrame,interiorShowZones} from '../public/kaubamaja3d/atrium/interior-show-program.js';
import {coordinatedCeilingFrame} from '../public/kaubamaja3d/atrium/mall-ceiling-program.js';
import {makeBuildingLayout} from '../public/kaubamaja3d/atrium/mall-building.js';
import {buildUpperLevel} from '../public/kaubamaja3d/atrium/mall-upper-level.js';
import {interiorPanoramaLayout} from '../public/kaubamaja3d/atrium/interior-panorama-layout.js';
const root=new URL('../public/kaubamaja3d/atrium/',import.meta.url);
test('eligible glass sections receive full-height content while the cafe stays clear',async()=>{
 const building=JSON.parse(await readFile(new URL('building-plan.json',root)));
 const plan=interiorPanoramaLayout(buildUpperLevel(makeBuildingLayout(building,[]),{box(){},glassPanel(){}}));
 const zones=interiorShowZones(plan),art=JSON.parse(await readFile(new URL(`media/${INTERIOR_SHOW_VERSION}/layout.json`,root)));
 assert.equal(plan.panes.length,60);
 for(const pane of plan.panes){
  const midpoint=(pane.u0+pane.u1)/2*plan.length,containing=z=>midpoint>z.offset&&midpoint<z.offset+z.length;
  const live=zones.filter(containing),authored=art.composition.zones.filter(containing);
  assert.equal(live.length,1);assert.equal(authored.length,1);
  // The changed cafe outline is clear. A 12 mm joint just outside it still
  // samples the old material strip; every pane retains its authored UV scale.
  assert.ok(pane.u0*plan.length>=authored[0].offset-1e-8);
  assert.ok(pane.u1*plan.length<=authored[0].offset+authored[0].length+1e-8);
  assert.ok(Math.abs(authored[0].length/authored[0].aspect-pane.height)<1e-8);
  assert.ok(Math.abs(live[0].line-authored[0].line)<1e-8);
  if(live[0].copy)for(const key of['offset','length','aspect'])assert.ok(Math.abs(live[0][key]-authored[0][key])<1e-8,key+' changed on a message surface');
  for(const key of['axis','direction','copy'])assert.equal(live[0][key],authored[0][key]);
 }
 assert.ok(zones.some(z=>z.aspect<.1));
 for(const zone of zones)assert.ok(zone.length>0);
 assert.ok(Math.abs(zones.reduce((sum,z)=>sum+z.length,0)-plan.length)<1e-8);
});
test('motion develops without repeated visibility pulses and holds the last city frame',()=>{
 const controls=['sketch','material','travel','invitation','brand','open','address','city'];let previous=interiorShowFrame(0);
 for(let frame=1;frame<=INTERIOR_SHOW_SECONDS*120;frame++){
  const next=interiorShowFrame(frame/120);for(const key of controls){assert.ok(next[key]>=previous[key]);assert.ok(next[key]<=1);assert.ok(next[key]-previous[key]<.025);}previous=next;
 }
 assert.equal(interiorShowFrame(2).material,0);assert.equal(interiorShowFrame(8).material,1);
 assert.equal(interiorShowFrame(21).chapter,'brand');assert.equal(interiorShowFrame(36).city,1);
 assert.equal(interiorShowFrame(42).ended,true);assert.equal(interiorShowFrame(42).city,1);assert.deepEqual(interiorShowFrame(80),interiorShowFrame(42));
});
test('ceiling material remains stable through each show and changes only between complete rounds',()=>{
 const seen=[];
 for(let cycle=0;cycle<4;cycle++){
  const first=coordinatedCeilingFrame(0,cycle);seen.push(first.scene);let progress=0;
  for(let t=0;t<=42;t+=.1){const next=coordinatedCeilingFrame(t,cycle);assert.equal(next.scene,first.scene);assert.ok(next.progress>=progress);progress=next.progress;}
  assert.equal(coordinatedCeilingFrame(42,cycle).progress,1);
 }
 assert.deepEqual(seen,['wood','coffers','sky','sunset']);
});
test('text has independent high-resolution artwork with intact glyph proportions and safe bounds',async()=>{
 const art=JSON.parse(await readFile(new URL(`media/${INTERIOR_SHOW_VERSION}/layout.json`,root)));
 assert.equal(art.labels.length,7);assert.equal(art.font,'Manrope');assert.equal(art.logoEncoding,'stroke-progress-background');
 for(const r of art.labels){assert.ok(r.height>=150);assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=2048&&r.y+r.height<=art.labelSize[1]);assert.ok(Math.abs(r.width/r.height-r.aspect)<1e-8);}
 for(const name of ['rooms','detail','city','invitation','labels','logo'])assert.ok((await readFile(new URL(`media/${INTERIOR_SHOW_VERSION}/${name}.png`,root))).length>1000);
});
