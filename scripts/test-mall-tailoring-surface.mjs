import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from '../public/kaubamaja3d/vendor/three.module.min.js';
import {coatGeometry} from '../public/kaubamaja3d/atrium/mall-person-shapes.js';
import {TailoringSurface} from '../public/kaubamaja3d/atrium/mall-tailoring-surface.js';

function compare(ray,original,accelerated){
  const expected=ray.intersectObject(original,false),actual=ray.intersectObject(accelerated,false);
  assert.equal(actual.length,expected.length);
  for(let i=0;i<actual.length;i++){
    assert(actual[i].point.distanceTo(expected[i].point)<1e-10);
    assert.equal(actual[i].distance,expected[i].distance);
    assert.equal(actual[i].faceIndex,expected[i].faceIndex);
    assert.deepEqual(actual[i].face,expected[i].face);
    assert.equal(actual[i].object,accelerated);
  }
}

test('fitted fabric rays retain the exact body surface at every band and boundary',()=>{
  const geometry=coatGeometry(),material=new T.MeshBasicMaterial({side:T.DoubleSide});
  const original=new T.Mesh(geometry,material),accelerated=new TailoringSurface(geometry,material),ray=new T.Raycaster();
  const source=geometry.index.array.slice();
  for(let row=-1;row<=65;row++)for(let angle=0;angle<12;angle++){
    const a=angle*Math.PI/6,x=Math.sin(a),z=Math.cos(a),y=accelerated.bottom+accelerated.height*row/64;
    ray.set(new T.Vector3(x,y,z),new T.Vector3(-x,0,-z));compare(ray,original,accelerated);
  }
  assert.deepEqual(geometry.index.array,source);
  accelerated.dispose();geometry.dispose();material.dispose();
});

test('vertical and transformed rays preserve the original intersection and distance limits',()=>{
  const geometry=coatGeometry(),material=new T.MeshBasicMaterial();
  const original=new T.Mesh(geometry,material),accelerated=new TailoringSurface(geometry,material),ray=new T.Raycaster();
  for(const mesh of [original,accelerated]){
    mesh.position.set(1,2,-3);mesh.rotation.set(.15,.7,.1);mesh.scale.set(1.3,1.1,.9);mesh.updateMatrixWorld(true);
  }
  for(let i=0;i<40;i++){
    const target=new T.Vector3(0,.8+i*.012,0).applyMatrix4(original.matrixWorld),origin=target.clone().add(new T.Vector3(.2,.8,1));
    ray.set(origin,target.clone().sub(origin).normalize());
    for(const far of [.3,2]){ray.far=far;compare(ray,original,accelerated);}
  }
  accelerated.dispose();geometry.dispose();material.dispose();
});

test('temporary fitting indices release without disposing the source garment',()=>{
  const geometry=coatGeometry(),material=new T.MeshBasicMaterial(),surface=new TailoringSurface(geometry,material);
  let sourceDisposed=false,indicesDisposed=0;
  geometry.addEventListener('dispose',()=>{sourceDisposed=true;});
  for(const band of surface.bands)band.mesh.geometry.addEventListener('dispose',()=>{indicesDisposed++;});
  surface.dispose();assert.equal(indicesDisposed,32);assert.equal(sourceDisposed,false);
  assert(geometry.attributes.position.count>0);surface.dispose();assert.equal(indicesDisposed,32);
  geometry.dispose();material.dispose();
});
