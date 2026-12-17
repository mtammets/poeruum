import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {makeBuildingLayout} from '../public/kaubamaja3d/atrium/mall-building.js';
import {makeWinterPark,parkBedPoint,distanceToParkPath} from '../public/kaubamaja3d/atrium/mall-park-layout.js';
import {cinematicTour,cinemaPose} from '../public/kaubamaja3d/atrium/mall-cinema.js';
import {makeNordicLandscape,containsLandscape,snowPosition} from '../public/kaubamaja3d/atrium/mall-landscape-layout.js';
const building=JSON.parse(await readFile(new URL('../public/kaubamaja3d/atrium/building-plan.json',import.meta.url)));
const layout=()=>makeBuildingLayout(building,[]);
const within=(r,x,z)=>x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1;

test('park paths join the entrance, all three outer wings and the cafe garden',()=>{
  const l=layout(),park=makeWinterPark(l),loop=park.paths[0];
  assert.ok(loop.closed&&loop.length>200&&loop.length<400);
  assert.deepEqual(loop.points[0],{...loop.points.at(-1),distance:0});
  for(const path of park.paths.slice(1))assert.ok(path.points.some(p=>distanceToParkPath(loop,p.x,p.z)<.05)||loop.points.some(p=>distanceToParkPath(path,p.x,p.z)<.05),path.id+' does not meet the park loop');
  for(const path of park.paths)for(let i=0;i<path.points.length;i++){
    const p=path.points[i],a=path.points[Math.max(0,i-1)],b=path.points[Math.min(path.points.length-1,i+1)],length=Math.hypot(b.x-a.x,b.z-a.z);
    for(const side of[-1,0,1]){
      const x=p.x-side*(b.z-a.z)/length*path.width/2,z=p.z+side*(b.x-a.x)/length*path.width/2;
      assert.ok(!l.upper.shell.rectangles.some(r=>within(r,x,z)),path.id+' intersects the building');
    }
  }
});

test('planting edges, tree trunks and lights leave the full path width clear',()=>{
  const park=makeWinterPark(layout());
  for(const bed of park.beds)for(let i=0;i<64;i++){
    const p=parkBedPoint(bed,i*Math.PI*2/64);
    assert.ok(park.paths.every(path=>distanceToParkPath(path,p.x,p.z)>path.width/2+.4),bed.id+' crosses a path');
  }
  for(const tree of park.trees){
    const radius=tree.kind==='birch'?.2:tree.height*.205;
    assert.ok(park.paths.every(path=>distanceToParkPath(path,tree.x,tree.z)>path.width/2+radius),JSON.stringify(tree));
  }
  for(const lamp of park.lamps)assert.ok(park.paths.every(path=>distanceToParkPath(path,lamp.x,lamp.z)>=path.width/2+.24));
  assert.ok(park.seatingAreas>=4);
});

test('existing low facade shots and drone tracks remain clear of new trees',()=>{
  const l=layout(),park=makeWinterPark(l);
  for(const shot of cinematicTour(l))for(let i=0;i<=30;i++){
    const [x,y,z]=cinemaPose(shot,shot.duration*i/30).eye;
    for(const t of park.trees){
      if(y>t.height+.5||y<0)continue;
      const radius=t.kind==='birch'?(y>t.height*.42?t.height*.39:.15):t.height*.23*Math.max(.1,1-y/t.height);
      assert.ok(Math.hypot(x-t.x,z-t.z)>radius+.3,shot.id+' crosses '+JSON.stringify(t));
    }
  }
});

test('park layout stays fixed across rebuilds and has bounded planting geometry',()=>{
  const l=layout(),park=makeWinterPark(l);
  assert.deepEqual(makeWinterPark(l),park);
  assert.ok(park.trees.length>=35&&park.trees.length<85);
  assert.ok(park.grasses.length>=200&&park.grasses.length<500);
  assert.ok(park.lamps.length>=20&&park.lamps.length<45);
  assert.equal(park.trees.filter(t=>t.kind==='birch').length>5,true);
  assert.equal(park.trees.filter(t=>t.kind==='spruce').length>15,true);
});

test('woodland and snowfall preserve the existing mountain view and stay outside the building',()=>{
  const l=layout(),before=makeNordicLandscape(l);l.exterior={park:makeWinterPark(l),navigation:{paved:before.paving}};
  const after=makeNordicLandscape(l);
  assert.deepEqual(after.mountains,before.mountains);
  assert.ok(after.forests.length>=150&&after.forests.length<250);
  for(const t of after.forests)assert.ok(l.exterior.park.paths.every(p=>distanceToParkPath(p,t.x,t.z)>=p.width/2+2));
  for(const f of after.snow.flakes)for(const seconds of[0,17,60,3600]){
    const p=snowPosition(after.snow,f,seconds);
    assert.ok(!after.snow.sheltered.some(r=>containsLandscape(r,p.x,p.z,.1)));
  }
});
