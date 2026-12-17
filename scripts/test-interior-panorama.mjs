import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeBuildingLayout} from '../public/kaubamaja3d/atrium/mall-building.js';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {buildUpperLevel} from '../public/kaubamaja3d/atrium/mall-upper-level.js';
import {interiorPanoramaLayout} from '../public/kaubamaja3d/atrium/interior-panorama-layout.js';
import {storefrontLayout,streetFrame} from './visuals/interior-story-layout.mjs';
import {INTERIOR_PANORAMA_MEDIA as media} from '../public/kaubamaja3d/atrium/interior-panorama-media.js';

const fixedPlan=JSON.parse(await readFile(new URL('../public/kaubamaja3d/atrium/building-plan.json',import.meta.url)));
const equal=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} differs from ${b}`);
function check(layout){
  const upper=buildUpperLevel(layout,{box(){},glassPanel(){}}),panorama=interiorPanoramaLayout(upper);
  const glassPanes=upper.panes.filter(p=>p.width>0&&!p.wall.raised&&upper.walls.includes(p.wall)&&p.wall.end-p.wall.start>1e-5);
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
    equal(p.y,glass.y);equal(p.y-p.height/2,5.59);equal(p.y+p.height/2,11.34);
    equal((p.x-glass.x)*p.nx+(p.z-glass.z)*p.nz,.12);
  }
  return panorama;
}
test('eligible upper windows share a continuous inward-facing panorama while cafe glass stays clear',()=>{
  const result=check(makeBuildingLayout(fixedPlan,[]));assert.equal(result.panes.length,60);
});
test('panorama remains closed as the joined building grows',()=>{
  for(const count of[0,6,20,60])check(makeLayout(Array.from({length:count},(_,i)=>({id:'s'+i,name:'Shop '+i,status:'open',products:[]}))));
});

test('storefront art keeps its aspect and fits every complete wall without compressed returns',()=>{
  const plan=check(makeBuildingLayout(fixedPlan,[]));
  const zones=plan.edges.map(e=>({offset:e.offset,length:e.length}));
  const cards=storefrontLayout(zones,media.width,media.height,plan.length),unit=media.width/plan.length;
  assert.ok(cards.length>10);
  assert.deepEqual([...new Set(cards.map(c=>c.kind))].sort(),[0,1,2,3]);
  for(const card of cards){
    equal(card.width/card.height,960/552);
    assert.ok(card.x>=card.zone.offset*unit);
    assert.ok(card.x+card.width<=(card.zone.offset+card.zone.length)*unit);
    assert.ok(card.y>=0&&card.y+card.height<=media.height);
    assert.ok(card.height>=media.height*.70,'short returns do not receive miniature storefronts');
  }
  for(let i=1;i<cards.length;i++)assert.ok(cards[i-1].x+cards[i-1].width<=cards[i].x);
  assert.equal(media.tileWidth*media.tiles,media.width);
  assert.equal(media.columns*media.rows,media.tiles);
  assert.equal(media.atlasWidth,(media.tileWidth+media.gutter*2)*media.columns);
  assert.equal(media.atlasHeight,(media.height+media.gutter*2)*media.rows);
  assert.ok(media.atlasWidth<=1920&&media.atlasHeight<=1080,'one sub-1080p video atlas');
});

test('storefront chapter draws first and changes continuously without overlapping messages',()=>{
  let previous=streetFrame(0);
  assert.equal(previous.material,0);assert.equal(previous.door,0);
  assert.equal(streetFrame(3).material,0);
  assert.equal(streetFrame(7).material,1);
  for(let i=1;i<=24*120;i++){
    const frame=streetFrame(i/120);
    for(const key of Object.keys(frame)){
      assert.ok(frame[key]>=0&&frame[key]<=1);
      assert.ok(Math.abs(frame[key]-previous[key])<.025,`${key} has a sudden change`);
    }
    assert.ok(frame.message*frame.invitation<1e-8,'headlines do not overlap');
    assert.ok(frame.material>=previous.material,'material reveal never flickers backwards');
    previous=frame;
  }
  assert.equal(previous.exit,1);
});
