import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from '../public/kaubamaja3d/vendor/three.module.min.js';
import {ShotVisibility} from '../public/kaubamaja3d/atrium/mall-visibility.js';

test('chunked visibility preparation agrees with exhaustive triangle raycasts through curved and solid fixtures',async()=>{
 const material=new T.MeshBasicMaterial({side:T.DoubleSide});
 const geometries=[new T.SphereGeometry(.9,40,28).translate(-1.3,1.8,-1),
  new T.CylinderGeometry(.24,.24,3.8,40).translate(1.2,2,-2.5),
  new T.BoxGeometry(1.5,2,.3).rotateY(.35).translate(-1,1.3,-4)];
 const meshes=geometries.map(g=>new T.Mesh(g,material)),visibility=new ShotVisibility();
 for(const mesh of meshes){mesh.updateMatrixWorld();visibility.add(mesh.geometry,material);}
 await visibility.prepareAsync(()=>Promise.resolve());
 const ray=new T.Raycaster(),eye=new T.Vector3(),target=new T.Vector3(),direction=new T.Vector3();let clear=0,blocked=0;
 for(const x of[-4,-2,0,2,4])for(let i=0;i<17;i++)for(let y=.4;y<4;y+=.6){
  eye.set(x,2.4,4);target.set(-4+i*.5,y,-8);direction.copy(target).sub(eye);
  ray.set(eye,direction.clone().normalize());ray.near=.06;ray.far=direction.length()-.13;
  const expected=ray.intersectObjects(meshes,false).length===0;
  assert.equal(visibility.clearRay(eye,target),expected,`ray ${x}, ${i}, ${y}`);
  if(expected)clear++;else blocked++;
 }
 assert.ok(clear>100&&blocked>100);
 geometries.forEach(g=>g.dispose());material.dispose();
});

test('a scene replacement cancels unfinished visibility preparation without publishing the old tree',async()=>{
 const geometry=new T.SphereGeometry(2,128,96).translate(0,3,0),material=new T.MeshBasicMaterial();
 const visibility=new ShotVisibility();visibility.add(geometry,material);let yielded=0;
 await visibility.prepareAsync(async()=>{yielded++;visibility.clear();});
 assert.ok(yielded>0);assert.equal(visibility.root,null);assert.equal(visibility.items.length,0);
 geometry.dispose();material.dispose();
});
