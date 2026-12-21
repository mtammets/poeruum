import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/kaubamaja3d/vendor/three.module.min.js';
import {coffeeCupGeometry,coffeeSurface,createCoffeeCups} from '../public/kaubamaja3d/atrium/mall-coffee-cup.js';
import {coffeeBrew,COFFEE_BREW} from '../public/kaubamaja3d/atrium/mall-coffee-brew.js';
import {coffeeStation,makeCafeLayout} from '../public/kaubamaja3d/atrium/mall-cafe-layout.js';

test('an empty ceramic cup has inward-facing walls, an interior floor and a closed underside',()=>{
  const geometry=coffeeCupGeometry(),material=new T.MeshBasicMaterial(),mesh=new T.Mesh(geometry,material);
  mesh.updateMatrixWorld(true);
  const ray=new T.Raycaster(),direction=new T.Vector3();
  for(const height of [-.07,0,.07,.11])for(let i=0;i<48;i++){
    const angle=(i+.5)/48*Math.PI*2;
    ray.set(new T.Vector3(0,height,0),direction.set(Math.sin(angle),0,Math.cos(angle)));
    const hit=ray.intersectObject(mesh)[0];
    assert(hit&&hit.distance<.132,`inner wall at ${height}, ${angle}`);
    assert(hit.face.normal.dot(direction)<0,'interior faces are visible without double-sided material');
  }
  ray.set(new T.Vector3(0,.3,0),new T.Vector3(0,-1,0));
  assert(Math.abs(ray.intersectObject(mesh)[0].point.y+.09)<1e-6,'empty cup shows its floor');
  ray.set(new T.Vector3(0,-.3,0),new T.Vector3(0,1,0));
  assert(Math.abs(ray.intersectObject(mesh)[0].point.y+.115)<1e-6,'closed ceramic base');
  for(let fill=.01;fill<=1;fill+=.05){
    const level=coffeeSurface(fill);ray.set(new T.Vector3(0,level.y,0),new T.Vector3(0,0,1));
    const radius=ray.intersectObject(mesh)[0].distance;
    assert(level.radius>=radius&&level.radius-radius<.001,'liquid meets the tapered interior');
  }
  geometry.dispose();material.dispose();
});

test('extraction fills the cup, connects both real outlets to the liquid and stops before pickup',()=>{
  const stage={life:new T.Scene()},cups=createCoffeeCups(stage,1,'test'),station=coffeeStation(makeCafeLayout());
  const state={position:station.guestCup,outlets:station.guestOutlets},matrix=new T.Matrix4();
  const stream=stage.life.getObjectByName('test streams'),coffee=stage.life.getObjectByName('test coffee');
  let previousFill=0,previousHeight=-1,sawFlow=false;
  for(let frame=0;frame<=COFFEE_BREW.take*30;frame++){
    const time=frame/30;Object.assign(state,coffeeBrew(time));cups.update([state],time);
    assert(state.fill>=previousFill&&state.fill<=1);previousFill=state.fill;
    assert.equal(coffee.count,state.fill>0?1:0,'an empty cup cannot show a full coffee surface');
    const height=coffeeSurface(state.fill).y;assert(height>=previousHeight);previousHeight=height;
    if(state.flow>0){
      sawFlow=true;assert.equal(stream.count,2);
      for(let i=0;i<2;i++){
        stream.getMatrixAt(i,matrix);
        const top=new T.Vector3(0,.5,0).applyMatrix4(matrix),bottom=new T.Vector3(0,-.5,0).applyMatrix4(matrix),outlet=state.outlets[i];
        assert(top.distanceTo(new T.Vector3(outlet.x,outlet.y+.002,outlet.z))<1e-5,'stream starts inside its nozzle');
        assert(Math.abs(bottom.y-(state.position.y+height))<1e-5,'stream ends at rising liquid surface');
        assert(Math.hypot(bottom.x-state.position.x,bottom.z-state.position.z)<coffeeSurface(state.fill).radius);
      }
    }else assert.equal(stream.count,0);
    if(time>=COFFEE_BREW.end)assert.equal(state.flow,0,'no jet remains during pickup');
    for(const mesh of stage.life.children){
      assert(mesh.count<=mesh.instanceMatrix.count);assert(mesh.instanceMatrix.array.every(Number.isFinite));
      assert.equal(mesh.material.transparent,false);assert.equal(mesh.material.depthWrite,true);
    }
  }
  assert(sawFlow);assert.equal(state.fill,1);
  cups.update([]);for(const mesh of stage.life.children)assert.equal(mesh.count,0,'no cup or flow after removal');
  cups.dispose();assert.equal(stage.life.children.length,0);
});
