import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/kaubamaja3d/vendor/three.module.min.js';
import {caretakerPose,caretakerBodyPoint,CARETAKER_BROOM as B} from '../public/kaubamaja3d/atrium/mall-caretaker.js';
import {createPeople} from '../public/kaubamaja3d/atrium/mall-people.js';

const actor={caretaker:true,seed:42,scale:1.35,phase:'sweeping',sweepStarted:0,sweepDuration:10,walked:0,moving:false,x:0,z:0,angle:0,floorHeight:.03};
const vector=p=>new T.Vector3(p.x,p.y,p.z);
const rotation=p=>new T.Quaternion(p.rotation.x,p.rotation.y,p.rotation.z,p.rotation.w);
const near=(actual,expected,tolerance=1e-6)=>assert(Math.abs(actual-expected)<tolerance,`${actual} != ${expected}`);
const at=phase=>.8+B.cycle*phase;

function bristleFloor(p){
  let lowest=Infinity;
  for(const x of[-.3-B.bristleWidth/2,.3+B.bristleWidth/2])
    for(const y of[B.bristleY-B.bristleHeight/2,B.bristleY+B.bristleHeight/2])
      for(const z of[-B.bristleDepth/2,B.bristleDepth/2]){
        lowest=Math.min(lowest,new T.Vector3(x,y,z).applyQuaternion(rotation(p)).y+p.bottom.y);
      }
  return lowest;
}

test('the broom remains rigid, the upper hand pushes and the lower hand guides along the shaft',()=>{
  const work=caretakerPose(actor,at(.2));
  const reference=vector(work.top).sub(vector(work.bottom));
  for(let i=0;i<=1200;i++){
    const p=caretakerPose(actor,i/120),shaft=vector(p.top).sub(vector(p.bottom));
    near(shaft.length(),B.shaftLength);
    assert(reference.clone().applyQuaternion(rotation(p)).distanceTo(shaft)<1e-6,'head and shaft share one rigid orientation');
    const upper=vector(p.bottom).lerp(vector(p.top),p.rightGrip);
    assert(upper.distanceTo(vector(p.right))<1e-6,'upper hand never leaves the handle');
    if(p.amount===1){
      const lower=vector(p.bottom).lerp(vector(p.top),p.leftGrip);
      assert(lower.distanceTo(vector(p.left))<1e-6,'guiding hand slides along the shaft, never across it');
      assert(p.right.y>p.left.y&&p.right.z<p.left.z,'upper hand is above and behind the guiding hand');
      assert(vector(p.right).distanceTo(vector(p.left))>.23,'hands keep a useful separation');
      near(p.rightGrip,B.rightGrip);near(p.direction.x,0);
      for(const [shoulder,palm,elbow,radial] of [[p.leftShoulder,p.leftPalm,p.leftElbow,p.leftRadial],[p.rightShoulder,p.rightPalm,p.rightElbow,p.rightRadial]]){
        near(vector(elbow).distanceTo(vector(shoulder)),B.armLength);
        near(vector(elbow).distanceTo(vector(palm)),B.armLength);
        near(vector(radial).dot(vector(p.direction)),0);
      }
    }
    assert(bristleFloor(p)>=B.groundY-1e-6,'bristles never pass through the pavement');
  }
  assert.equal(caretakerPose({caretaker:false},1),null);
});

test('the working stroke moves across the bristles, with a raised and dust-free return',()=>{
  let previous;
  for(let i=1;i<100;i++){
    const p=caretakerPose(actor,at(B.pushFraction*i/100));
    assert(p.contact);assert(p.push>0);near(bristleFloor(p),B.groundY);
    if(previous){
      const motion=vector(p.bottom).sub(vector(previous.bottom));
      assert(motion.z>0,'push the dirt forward');
      near(motion.dot(new T.Vector3(1,0,0).applyQuaternion(rotation(p))),0,1e-6);
    }
    previous=p;
  }
  previous=null;
  for(let i=1;i<100;i++){
    const p=caretakerPose(actor,at(B.pushFraction+(1-B.pushFraction)*i/100));
    assert(!p.contact);assert.equal(p.push,0);assert(bristleFloor(p)>B.groundY);
    if(previous&&(i-1)/100>=(B.liftEnd-B.pushFraction)/(1-B.pushFraction))assert(p.bottom.z<=previous.bottom.z+1e-10,'return and lower without dragging dirt back');
    previous=p;
  }
  for(const phase of[0,B.pushFraction,B.liftEnd,B.returnEnd,1]){
    const before=caretakerPose(actor,at(phase)-.00001),after=caretakerPose(actor,at(phase)+.00001);
    assert(vector(before.bottom).distanceTo(vector(after.bottom))<.00001,'stroke transitions do not jump');
  }
});

test('weight shifts over a staggered stance while both soles stay planted during the stroke',()=>{
  const initial=caretakerPose(actor,at(.01));let previous=initial;
  for(let i=1;i<=200;i++){
    const p=caretakerPose(actor,at(i/201));
    for(const side of[-1,1]){
      const foot=p.feet[side];
      near(foot.x,initial.feet[side].x);near(foot.z,initial.feet[side].z);near(foot.y,.2);
      near(vector(foot.hip).distanceTo(vector(foot.knee)),.3);
      near(vector(foot.knee).distanceTo(new T.Vector3(foot.x,foot.y+.045,foot.z)),.3);
    }
    assert(p.feet[-1].z>p.feet[1].z+.3,'one foot leads the other');
    assert(p.body.z>p.feet[1].z&&p.body.z<p.feet[-1].z,'hips remain inside the stance');
    if(p.contact&&previous.contact&&p.stroke>previous.stroke)assert(p.body.z>previous.body.z,'body follows the working stroke');
    previous=p;
  }
  const extended=caretakerPose(actor,at(B.pushFraction));
  assert(extended.leftGrip>initial.leftGrip,'lower hand permits the shaft to slide');
  assert(extended.body.z-initial.body.z>.1,'sweeping is not an arms-only movement');
  for(const time of[0,10]){
    const before=caretakerPose(actor,time),after=caretakerPose(actor,time+.00001);
    for(const side of[-1,1])assert(vector(before.feet[side].knee).distanceTo(vector(after.feet[side].knee))<.00001,'knees enter and leave the stance continuously');
  }
});

test('the shaft clears the head and the carried brush stays outside the walking legs',()=>{
  for(let i=0;i<=500;i++){
    const time=i/50,p=caretakerPose(actor,time),pitch=p.headPitch;
    for(const [cy,cz,rx,ry,rz] of[
      [1.58+Math.sin(time*1.6+actor.seed)*.008,.015,.29,.31,.27],
      [1.86,-.025,.32,.17,.285],[2.01,-.025,.06,.06,.06],[1.535,.29,.056,.055,.054],
    ]){
      const head=new T.Matrix4().compose(
        vector(caretakerBodyPoint(p.body,{x:0,y:1.42+(cy-1.42)*Math.cos(pitch)-cz*Math.sin(pitch),z:(cy-1.42)*Math.sin(pitch)+cz*Math.cos(pitch)})),
        new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),pitch+p.body.pitch),
        new T.Vector3(rx+B.shaftRadius,ry+B.shaftRadius,rz+B.shaftRadius)).invert();
      for(let j=0;j<=32;j++){
        const point=vector(p.bottom).lerp(vector(p.top),j/32).applyMatrix4(head);
        assert(point.length()>1,`handle must clear head at t=${time}, part=${cy}, shaft=${j/32}`);
      }
    }
  }
  const carry=caretakerPose({...actor,phase:'walking'},4);
  for(const x of[-B.headWidth/2,B.headWidth/2])for(const y of[-.12,.05])for(const z of[-.1,.1]){
    const corner=new T.Vector3(x,y,z).applyQuaternion(rotation(carry)).add(vector(carry.bottom));
    assert(corner.x>.25,'carry the wide brush outside the leg silhouette');
  }
});

test('the rendered shaft and bristles follow the same pose at different scales and floor heights',()=>{
  const previousDocument=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
  const scene=new T.Scene();let people;
  try{
    people=createPeople(scene,1);
    const handle=scene.getObjectByName('People handle'),bristles=scene.getObjectByName('People broomBristles'),grips=scene.getObjectByName('People grip');
    const matrix=new T.Matrix4();
    for(const scale of[1.2,1.35,1.6])for(const floorHeight of[.03,.065,5.85])for(const time of[0,.4,.79,at(.1),at(.5),at(.7),at(.9),9.6,10]){
      const a={...actor,scale,floorHeight,x:2,z:-3,angle:.7};
      people.draw([a],time);
      const p=caretakerPose(a,time);
      const root=new T.Matrix4().compose(new T.Vector3(a.x,floorHeight-B.groundY*scale,a.z),
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),a.angle),new T.Vector3(scale,scale,scale));
      handle.getMatrixAt(0,matrix);
      for(const [y,end] of [[-.5,p.bottom],[.5,p.top]]){
        assert(new T.Vector3(0,y,0).applyMatrix4(matrix).distanceTo(vector(end).applyMatrix4(root))<1e-5);
      }
      const hands=p.grasp>.99?[p.left,p.right]:[p.right];
      assert.equal(grips.count,hands.length);
      for(let index=0;index<hands.length;index++){
        grips.getMatrixAt(index,matrix);
        assert(new T.Vector3().applyMatrix4(matrix).distanceTo(vector(hands[index]).applyMatrix4(root))<1e-5,'rendered fingers enclose the handle');
        assert(new T.Vector3(0,1,0).transformDirection(matrix).distanceTo(vector(p.direction).transformDirection(root))<1e-5,'grip opening follows the shaft axis');
      }
      let minimum=Infinity;assert.equal(bristles.count,1);bristles.getMatrixAt(0,matrix);
      for(let vertex=0;vertex<bristles.geometry.attributes.position.count;vertex++){
        const point=new T.Vector3().fromBufferAttribute(bristles.geometry.attributes.position,vertex).applyMatrix4(matrix);
        minimum=Math.min(minimum,point.y);
      }
      assert(minimum>=floorHeight-1e-5);
      if(p.contact)near(minimum,floorHeight,1e-5);
    }
  }finally{
    people?.dispose();
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
  }
});
