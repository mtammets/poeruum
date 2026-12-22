import test from 'node:test';import assert from 'node:assert/strict';
import * as T from '../public/kaubamaja3d/vendor/three.module.min.js';import {geometryFor} from '../public/kaubamaja3d/atrium/mall-cinema-worker.js';
import {CinemaRenderer} from '../public/kaubamaja3d/atrium/mall-cinema-renderer.js';
import {cinemaKey} from '../public/kaubamaja3d/atrium/mall-camera-view.js';
function sources(depth){const camera=new T.PerspectiveCamera(60,1,.08,400);camera.updateMatrixWorld();const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);return{shot:{space:'exterior'},eye:camera.position.clone(),vp,frustum:new T.Frustum().setFromProjectionMatrix(vp),depth:depth===undefined?null:{width:32,height:32,data:new Float32Array(32*32*4).fill(depth)}};}
function mesh(w=.1,z=-5,masked=false){const m=new T.MeshBasicMaterial({color:'#48614a',transparent:masked});m.userData.cinemaColor=m.color.clone();const o=new T.Mesh(new T.PlaneGeometry(w,w),m);o.position.z=z;return o;}
function build(objects,views){const root=new T.Group();root.add(...objects);root.updateMatrixWorld(true);const i=geometryFor(root,views);let next;do{next=i.next();}while(!next.done);return next.value;}

test('projection preparation removes hidden small surfaces only when both anchors hide them',()=>{
 assert.equal(build([mesh()],[sources(2),sources(2)]).attributes.position.count,0);
 assert.equal(build([mesh()],[sources(2),sources(10)]).index.count,6);
 assert.equal(build([mesh(20)],[sources(2),sources(2)]).index.count,6,'large and clipped polygons stay conservative');
 assert.equal(build([mesh()],[sources()]).index.count,6,'missing readback must retain geometry');
});
test('prepared projection coordinates match source cameras without mutating the model',()=>{
 const o=mesh(1),before=o.geometry.attributes.position.array.slice(),view=sources(),g=build([o],[view]);
 assert.deepEqual(o.geometry.attributes.position.array,before);
 for(let i=0;i<g.attributes.position.count;i++){
  const p=new T.Vector4(g.attributes.position.getX(i),g.attributes.position.getY(i),g.attributes.position.getZ(i),1).applyMatrix4(view.vp);
  for(const [axis,value]of p.toArray().entries())assert.ok(Math.abs(g.attributes.anchor0.array[i*4+axis]-value)<.00001);
 }
 assert.equal(g.attributes.anchor0,g.attributes.anchor1,'one source shares its projection buffer');
});
test('opaque surfaces and alpha cutouts keep separate draw groups and exclude out-of-view geometry',()=>{
 const cutout=mesh(.2,-4,true),behind=mesh(.1,5),g=build([mesh(),cutout,behind],[sources()]);
 assert.equal(g.attributes.position.count,8);assert.deepEqual(g.groups.map(g=>[g.count,g.materialIndex]),[[6,0],[6,1]]);
 assert.equal(g.index.count,12);
});

test('large camera meshes preserve every triangle across typed chunks and use 32-bit indices',()=>{
 const o=mesh(1);o.geometry=new T.PlaneGeometry(1,1,260,260);
 const g=build([o],[sources(),sources()]);
 assert.equal(g.attributes.position.count,261*261);
 assert.equal(g.index.count,260*260*6);
 assert.ok(g.index.array instanceof Uint32Array);
 assert.equal(g.attributes.anchor1.count,g.attributes.position.count);
 for(const i of g.index.array)assert.ok(i<g.attributes.position.count);
 assert.deepEqual(g.groups,[{start:0,count:g.index.count,materialIndex:0}]);
});

test('a two-camera budget protects both the displayed view and the next promised edit',()=>{
 const shots=['current','next','lookahead'].map(id=>({id,cinema:{}})),ids=shots.map(cinemaKey),disposed=[];
 let protectedShots=shots.slice(0,2);
 const geometry=id=>({dispose(){disposed.push(id);}}),cinema=Object.assign(Object.create(CinemaRenderer.prototype),{
  proxies:new Map(ids.slice(0,2).map(id=>[id,{geometry:geometry(id)}])),requests:new Map(),proxyLimit:2,
  protectedShots:()=>protectedShots,pending:null,
 });
 assert.equal(cinema.canPrepare(ids[2]),false);
 cinema.finish({id:ids[2]},geometry('late result'));
 assert.deepEqual([...cinema.proxies.keys()],ids.slice(0,2));
 assert.deepEqual(disposed,['late result']);
 protectedShots=shots.slice(1);
 assert.equal(cinema.canPrepare(ids[2]),true);
 cinema.finish({id:ids[2]},geometry(ids[2]));
 assert.deepEqual([...cinema.proxies.keys()],ids.slice(1));
 assert.deepEqual(disposed,['late result',ids[0]]);
});
