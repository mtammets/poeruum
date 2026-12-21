import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/kaubamaja3d/vendor/three.module.min.js';
import {createPeople} from '../public/kaubamaja3d/atrium/mall-people.js';
import {visitorWardrobeGeometry} from '../public/kaubamaja3d/atrium/mall-visitor-wardrobe.js';

test('tailored panels and hair have valid indexed surfaces',()=>{
  for(const [name,geometry] of Object.entries(visitorWardrobeGeometry())){
    for(const attribute of Object.values(geometry.attributes))assert(attribute.array.every(Number.isFinite),name);
    assert(geometry.index.array.every(index=>index<geometry.attributes.position.count),name);
    geometry.computeBoundingBox();assert(!geometry.boundingBox.isEmpty(),name);geometry.dispose();
  }
});

test('a full visitor catalogue fits mesh capacity in motion and keeps seated shoes on the floor',()=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
  const scene=new T.Scene();let people;
  try{
    people=createPeople(scene,120);
    const matrix=new T.Matrix4(),box=new T.Box3();
    for(const pose of['standing','walking','seated']){
      const actors=Array.from({length:120},(_,seed)=>({seed,x:(seed%12)*2,z:Math.floor(seed/12)*2,
        scale:1.42+(seed%3)*.035,floorHeight:seed%2?5.85:.065,angle:seed*.13,
        phase:pose==='seated'?'cafe_seated':'in_store',walked:pose==='walking'?1.3:0,
        moving:pose==='walking',sit:pose==='seated'?1:0,
        seat:pose==='seated'?{height:.52,hip:{x:(seed%12)*2,z:Math.floor(seed/12)*2}}:null}));
      people.draw(actors,3);
      for(const mesh of scene.children.filter(object=>object.isInstancedMesh)){
        assert(mesh.count<=mesh.instanceMatrix.count,`${mesh.name}: capacity`);
        assert(mesh.instanceMatrix.array.subarray(0,mesh.count*16).every(Number.isFinite),`${mesh.name}: ${pose}`);
      }
      if(pose==='walking')continue;
      const shoes=scene.children.find(mesh=>mesh.name==='People shoe');shoes.geometry.computeBoundingBox();
      for(const [index,actor] of actors.entries())for(const foot of[1,3]){
        shoes.getMatrixAt(index*4+foot,matrix);box.copy(shoes.geometry.boundingBox).applyMatrix4(matrix);
        assert(Math.abs(box.min.y-actor.floorHeight)<.002,`${pose} visitor ${index}: shoe contact`);
      }
    }
    people.draw([],4);
    for(const mesh of scene.children.filter(object=>object.isInstancedMesh))assert.equal(mesh.count,0,mesh.name);
  }finally{people?.dispose();globalThis.document=previous;}
});
