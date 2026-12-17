import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from '../public/kaubamaja3d/vendor/three.module.min.js';
import {cinematicTour,cinemaPose,cinemaSequence} from '../public/kaubamaja3d/atrium/mall-cinema.js';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {buildUpperLevel} from '../public/kaubamaja3d/atrium/mall-upper-level.js';
import {cafeAtriumBounds,cafeAtriumHeight} from '../public/kaubamaja3d/atrium/mall-cafe-atrium.js';
const layout=n=>makeLayout(Array.from({length:n},(_,i)=>({id:'s'+i,status:'open',products:[]})));
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

test('all exterior shots travel through both cuts, including the final facade',()=>{
 for(const count of[0,14,60])for(const pass of[0,1]){
  const shots=cinemaSequence(cinematicTour(layout(count)),pass).filter(s=>s.space==='exterior');
  assert.ok(shots.length>=9);
  for(const s of shots){
   assert.ok(s.cinema&&!s.cinema.stationary,s.id+' is locked off');
   for(const age of[0,.01,s.duration/2,s.duration-.01,s.duration,s.duration+.25]){
    const speed=distance(cinemaPose(s,age).eye,cinemaPose(s,age+1/30).eye)*30;
    assert.ok(speed>.08&&speed<.65,s.id+' must maintain a gentle flight through the cut');
   }
  }
 }
});

test('cafe drones remain outside and look through real window apertures into the cafe',()=>{
 const l=layout(14),bounds=cafeAtriumBounds(l.cafe),upper=buildUpperLevel(l,{box(){},glassPanel(){}});
 const windows=upper.panes.filter(p=>p.wall.raised).map(p=>p.points||(p.wall.axis==='x'?
  [[p.x-p.width/2,p.y-p.height/2,p.z],[p.x+p.width/2,p.y-p.height/2,p.z],[p.x+p.width/2,p.y+p.height/2,p.z],[p.x-p.width/2,p.y+p.height/2,p.z]]:
  [[p.x,p.y-p.height/2,p.z-p.width/2],[p.x,p.y-p.height/2,p.z+p.width/2],[p.x,p.y+p.height/2,p.z+p.width/2],[p.x,p.y+p.height/2,p.z-p.width/2]])).map(points=>points.map(p=>new Vector3(...p)));
 const shots=cinematicTour(l).filter(s=>s.id.startsWith('scenery:drone-cafe-'));assert.equal(shots.length,2);
 for(const shot of shots)for(let i=0;i<=100;i++){
  const {eye,aim}=cinemaPose(shot,shot.duration*i/100),[x,y,z]=eye;
  assert.ok(x<bounds.x0-.8||x>bounds.x1+.8||z<bounds.z0-.8||z>bounds.z1+.8||y>cafeAtriumHeight(l.cafe,z)+.8,shot.id+' crosses the glass');
  assert.ok(aim[0]>bounds.x0&&aim[0]<bounds.x1&&aim[2]>bounds.z0&&aim[2]<bounds.z1);
  const origin=new Vector3(...eye),target=new Vector3(...aim),ray=new Ray(origin,target.clone().sub(origin).normalize()),hit=new Vector3();
  assert.ok(windows.some(p=>[[0,1,2],[0,2,3]].some(indices=>{
   const point=ray.intersectTriangle(...indices.map(k=>p[k]),false,hit);return point&&origin.distanceTo(point)<origin.distanceTo(target);
  })),shot.id+' does not look through a real cafe window');
 }
});
