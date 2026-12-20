import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/kaubamaja3d/vendor/three.module.min.js';
import {createPeople} from '../public/kaubamaja3d/atrium/mall-people.js';
import {workPose,workStation,workTasks} from '../public/kaubamaja3d/atrium/mall-work.js';

const actor={builder:true,seed:22,scale:1.455,phase:'working',workStarted:0,walked:0,moving:false,x:workStation.x,z:workStation.z,angle:workStation.angle,floorHeight:.148};
const point=p=>new T.Vector3(p.x,p.y,p.z);
const near=(a,b)=>assert(Math.abs(a-b)<.00001,`${a} != ${b}`);

test('the working arms keep their reach and the support hand stays beside the tool',()=>{
  for(const scale of[1.35,1.455,1.6])for(const workTask of workTasks)for(let frame=0;frame<300;frame++){
    const p=workPose({...actor,scale,workTask},frame/30);
    for(const side of[-1,1]){
      const hand=side===1?p.right:p.left,elbow=side===1?p.rightElbow:p.leftElbow,shoulder=new T.Vector3(side*.195,1.245,0);
      assert([...Object.values(hand),...Object.values(elbow)].every(Number.isFinite));
      assert(point(hand).distanceTo(shoulder)<=.70+.00001,'hands remain within the two arm segments');
      if(p.amount===1){near(point(elbow).distanceTo(shoulder),.35);near(point(elbow).distanceTo(point(hand)),.35);}
    }
    if(p.amount===1&&workTask!=='measure')assert(point(p.left).distanceTo(point(p.right))>.25,'supporting hand is clear of the tool');
  }
});

test('the rendered hammer face and screwdriver tip contact the actual workbench fastener',()=>{
  const previousDocument=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
  const scene=new T.Scene();let people;
  try{
    people=createPeople(scene,1);
    const hammer=scene.getObjectByName('People hammerMetal'),driver=scene.getObjectByName('People driverShaft'),matrix=new T.Matrix4();
    hammer.geometry.computeBoundingBox();driver.geometry.computeBoundingBox();
    const front=hammer.geometry.boundingBox.max.z,face=new T.Box3(),vertices=hammer.geometry.attributes.position;
    for(let i=0;i<vertices.count;i++)if(Math.abs(vertices.getZ(i)-front)<.00001)face.expandByPoint(new T.Vector3().fromBufferAttribute(vertices,i));
    const faceCenter=face.getCenter(new T.Vector3()),tip=new T.Vector3(0,driver.geometry.boundingBox.min.y,0);
    // The room geometry places this nail at (-.93, 1.5165, -2.67).
    for(const scale of[1.35,1.455,1.6])for(const floorHeight of[.148,5.85])for(const workTask of['hammer','assemble']){
      const a={...actor,scale,floorHeight,workTask};people.draw([a],3);
      const tool=workTask==='hammer'?hammer:driver,contact=(workTask==='hammer'?faceCenter:tip).clone();
      assert.equal(tool.count,1);tool.getMatrixAt(0,matrix);contact.applyMatrix4(matrix);
      assert(contact.distanceTo(new T.Vector3(-.93,1.5165+floorHeight-.148,-2.67))<.00001,`${workTask} contacts the fastener at scale ${scale}`);
      if(workTask==='hammer')assert(workPose(a,3).impact,'sound is triggered by the impact pose');
      for(const object of scene.children)if(object.isInstancedMesh)assert(object.count<=object.instanceMatrix.count,'tool instances fit their capacity');
    }
    const heads=scene.getObjectByName('People ball'),inverseHead=new T.Matrix4(),localToHead=new T.Matrix4();
    for(let frame=24;frame<=270;frame++){
      people.draw([{...actor,workTask:'hammer'}],frame/30);
      heads.getMatrixAt(2,inverseHead);inverseHead.invert();
      for(const tool of[hammer,scene.getObjectByName('People hammerHandle')]){
        tool.getMatrixAt(0,matrix);localToHead.multiplyMatrices(inverseHead,matrix);
        const positions=tool.geometry.attributes.position;
        for(let i=0;i<positions.count;i++)assert(new T.Vector3().fromBufferAttribute(positions,i).applyMatrix4(localToHead).length()>1.03,'hammer clears the face throughout the swing');
      }
    }
  }finally{
    people?.dispose();
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
  }
});
