import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/kaubamaja3d/vendor/three.module.min.js';
import {HANDOFF,CUP_GRIP,coffeeWorld,makeHandoff,handoffFrame} from '../public/kaubamaja3d/atrium/mall-coffee-motion.js';
import {coffeePose,StaffCoffee} from '../public/kaubamaja3d/atrium/mall-staff-coffee.js';
import {cafeReadingPose,readingMotion,createCafeCups,newspaperGeometry} from '../public/kaubamaja3d/atrium/mall-cafe-reading.js';
import {createPeople} from '../public/kaubamaja3d/atrium/mall-people.js';
import {makeCafeLayout,CAFE_FLOOR} from '../public/kaubamaja3d/atrium/mall-cafe-layout.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('newspaper printing reads left to right from both physical sides of either leaf',()=>{
  for(const side of[-1,1]){
    const geometry=newspaperGeometry(side),p=geometry.attributes.position,uv=geometry.attributes.uv,n=geometry.attributes.normal;
    const front=[],back=[];
    for(let i=0;i<p.count;i++)(n.getZ(i)>0?front:back).push(i);
    assert.equal(front.length,back.length);assert(front.length>0);
    for(const [vertices,direction,half]of[[front,1,1],[back,-1,0]]){
      const row=vertices.filter(i=>Math.abs(p.getY(i)-p.getY(vertices[0]))<1e-6).sort((a,b)=>direction*(p.getX(a)-p.getX(b)));
      assert(row.length>1);
      for(let i=1;i<row.length;i++)assert(uv.getX(row[i])>uv.getX(row[i-1]),'print must advance in the viewer’s reading direction');
      assert(vertices.every(i=>uv.getY(i)>=half*.5-1e-6&&uv.getY(i)<=(half+1)*.5+1e-6),'each face uses its own printed page');
    }
    geometry.dispose();
  }
});

test('a receptionist putting down a different cup cannot clear the barista\'s customer cup',()=>{
  const cup={owner:'reception'},customerCup={owner:'barista'};
  const routine={cup,actor:{id:'reception',coffeeHeld:cup},barista:{id:'barista',coffeeHeld:customerCup}};
  StaffCoffee.prototype.assignCup.call(routine,'desk');
  assert.equal(routine.actor.coffeeHeld,null);assert.equal(routine.barista.coffeeHeld,customerCup);
});

test('one cup is supported until the recipient grips it, with no transfer jump or change of size',()=>{
  const b={id:'barista',staff:'barista',scale:1.4,floorHeight:CAFE_FLOOR,x:-12.04,z:-17.22};
  const a={id:'reader',scale:1.49,floorHeight:CAFE_FLOOR,x:-10.59,z:-17.05,cafeVisit:{reading:true}};
  b.angle=Math.atan2(a.x-b.x,a.z-b.z);a.angle=Math.atan2(b.x-a.x,b.z-a.z);
  const cup={fill:1,physical:true,relativeAngle:0},start=coffeeWorld(b,{x:.22,y:1.1,z:.19});
  const h=makeHandoff(b,a,start,b.angle);
  b.coffeeAction={kind:'handoff_give',handoff:h};a.coffeeAction={kind:'handoff_receive',handoff:h};
  let previous=start,graspBeforeTransfer=false;
  for(let frame=0;frame<=Math.round(HANDOFF.end*120);frame++){
    h.age=frame/120;b.coffeeHeld=h.age<HANDOFF.transfer?cup:null;a.coffeeHeld=b.coffeeHeld?null:cup;
    const poses=[coffeePose(b),coffeePose(a)],holders=poses.filter(p=>p.cup);
    assert.equal(holders.length,1);assert.equal(holders[0].cup.physical,true);
    const position=coffeeWorld(b.coffeeHeld?b:a,holders[0].cup),expected=handoffFrame(h);
    assert(distance(position,expected.position)<1e-10,'ownership does not affect the world-space cup');
    assert(distance(position,previous)<.02,'no per-frame position jump');previous=position;
    const handle={x:position.x+Math.cos(expected.angle)*CUP_GRIP,y:position.y,z:position.z-Math.sin(expected.angle)*CUP_GRIP};
    if(h.age>=HANDOFF.grasp){
      assert(distance(coffeeWorld(a,poses[1].right),handle)<1e-10,'the recipient keeps the handle throughout withdrawal');
      if(b.coffeeHeld)graspBeforeTransfer=true;
    }
    if(h.age>=.45&&h.age<=1.8)assert(distance(coffeeWorld(b,poses[0].left),{...position,y:position.y-.14})<1e-10,'the barista supports the base before releasing');
    for(const index of[0,1])for(const [side,key]of[[-1,'left'],[1,'right']]){
      const shoulder={x:side*.195,y:1.245,z:0};
      assert(distance(poses[index][key],shoulder)<.73,'the hand remains within arm reach');
    }
  }
  assert(graspBeforeTransfer);
  a.coffeeAction={kind:'walk',age:0};
  assert(distance(coffeeWorld(a,coffeePose(a).cup),previous)<1e-10,'carrying begins at the completed handoff position');
});

test('the rendered cup clears both newspaper pages throughout pickup, sip and return in either seat orientation',()=>{
  const original=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){},fillText(){},translate(){}})})};
  const scene=new T.Scene(),layout=makeCafeLayout();let people,cups;
  try{
    people=createPeople(scene,1);cups=createCafeCups({life:scene});
    const matrix=new T.Matrix4(),cupMatrix=new T.Matrix4(),cupBox=new T.Box3(),paperBox=new T.Box3();
    const held=scene.getObjectByName('People held coffee'),table=scene.getObjectByName('Cafe reader cups');
    held.geometry.computeBoundingBox();table.geometry.computeBoundingBox();
    const pages=['People newspaperLeft','People newspaperRight'].map(name=>scene.getObjectByName(name));
    for(const page of pages)page.geometry.computeBoundingBox();
    for(const scale of[1.42,1.455,1.49])for(const seat of layout.seats.slice(0,2)){
      const item=layout.tables.find(t=>t.id===seat.table),c=Math.cos(seat.angle);
      const tableCup={x:item.x+c*.24,y:CAFE_FLOOR+1.38,z:item.z-c*.48};
      const a={id:'reader',seed:1,scale,x:seat.x,z:seat.z,angle:seat.angle,floorHeight:CAFE_FLOOR,seat,sit:1,
        phase:'cafe_seated',leisure:'newspaper',leisureAt:0,moving:false,walked:0,intent:{reading:true},cafeVisit:{reading:true,seat,tableCup}};
      const cafe={sim:{actors:new Map([[a.id,a]]),layout:{cafe:layout}},cups:new Map([[seat.id,{owner:a.id,position:tableCup}]])};
      let previous=tableCup,sawLift=false,sawReturn=false;
      for(let frame=6*60;frame<=13*60;frame++){
        const time=frame/60;people.draw([a],time);cups.update(cafe,time);
        assert.equal(held.count+table.count,1,'exactly one copy of the cup is visible');
        const visible=held.count?held:table;visible.getMatrixAt(0,cupMatrix);
        cupBox.copy(visible.geometry.boundingBox).applyMatrix4(cupMatrix);
        const position=new T.Vector3().setFromMatrixPosition(cupMatrix);
        assert(distance(position,previous)<.03,'no jump at pickup, release or the return to reading');previous=position;
        const size=new T.Vector3(),rotation=new T.Quaternion(),translation=new T.Vector3();cupMatrix.decompose(translation,rotation,size);
        assert(size.distanceTo(new T.Vector3(1,1,1))<1e-6,'the cup keeps its physical size across people and surfaces');
        for(const page of pages){
          page.getMatrixAt(0,matrix);paperBox.copy(page.geometry.boundingBox).applyMatrix4(matrix);
          assert(!paperBox.intersectsBox(cupBox),`cup and paper bounds overlap at ${time.toFixed(3)}, angle ${seat.angle}, scale ${scale}`);
        }
        const motion=readingMotion(a,time),pose=cafeReadingPose(a,time);
        if(motion.held){
          const handle=new T.Vector3(CUP_GRIP,0,0).applyMatrix4(cupMatrix);
          assert(distance(coffeeWorld(a,pose.right),handle)<1e-5,'rendered handle remains in the hand');
          sawLift||=position.y>tableCup.y+.2;
          if(time>10.75)sawReturn||=distance(position,tableCup)<1e-5;
        }
      }
      assert(sawLift&&sawReturn,'the action completes pickup and replacement before the paper rises');
    }
  }finally{people?.dispose();cups?.dispose();globalThis.document=original;}
});
