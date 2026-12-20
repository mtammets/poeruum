import test from 'node:test';
import assert from 'node:assert/strict';
import {initBrowsing, browseRandom} from '../public/kaubamaja3d/atrium/mall-browsing.js';
import {walkingSpeed,walkingStep,updateGait,pedestrianSpeed} from '../public/kaubamaja3d/atrium/mall-walking.js';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {MallSimulation} from '../public/kaubamaja3d/atrium/mall-simulation.js';
import {MallStaff} from '../public/kaubamaja3d/atrium/mall-staff.js';
import {forecast} from '../public/kaubamaja3d/atrium/mall-editing.js';
import {gaitPhase, footPose, actorFootPose, gaitMotion, FootfallTracker} from '../public/kaubamaja3d/atrium/mall-gait.js';
import {CAFE_FLOOR} from '../public/kaubamaja3d/atrium/mall-cafe-layout.js';

const stores=Array.from({length:14},(_,i)=>({id:'s'+i,status:'open',products:[]}));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('a crowd includes leisurely and brisk walkers whose personal pace survives later browsing and floor changes',()=>{
  const people=Array.from({length:96},(_,i)=>{const a={id:'walking-guest-'+i,seed:i};initBrowsing(a,0);return a;});
  assert.ok(people.filter(a=>a.walkSpeed<1.2).length>=5,'include visibly slower walkers');
  assert.ok(people.filter(a=>a.walkSpeed>1.9).length>=10,'include visibly faster walkers');
  for(const a of people){
    const pace=a.walkSpeed,copy={id:a.id,seed:a.seed};initBrowsing(copy,100);
    assert.equal(copy.walkSpeed,pace,'a visitor retains their pace when reconstructed');
    for(let i=0;i<20;i++)browseRandom(a);
    initBrowsing(a,200);assert.equal(a.walkSpeed,pace);
    assert.equal(walkingSpeed({...a,upperVisit:{},floorHeight:CAFE_FLOOR}),pace);
    assert.ok(walkingSpeed({...a,cafeVisit:{},floorHeight:CAFE_FLOOR})<pace);
    assert.ok(walkingSpeed({...a,phase:'looking',browsePace:1.08})<=2.2);
  }
  const slow=people.reduce((a,b)=>a.walkSpeed<b.walkSpeed?a:b),fast=people.reduce((a,b)=>a.walkSpeed>b.walkSpeed?a:b);
  for(const context of [{},{upperVisit:{},floorHeight:CAFE_FLOOR},{cafeVisit:{},floorHeight:CAFE_FLOOR},{builder:true}]){
    assert.ok(walkingSpeed({...fast,...context})/walkingSpeed({...slow,...context})>1.7,'activity must preserve the difference in pace');
  }
});

test('ground, gallery and cafe movement agree with camera forecasts and the distance used to animate feet',()=>{
  for(const pace of [1.05,1.6,2.15])for(const area of ['ground','gallery','cafe']){
    const sim=new MallSimulation(makeLayout(stores));
    const start=area==='ground'?{x:-10,z:5}:area==='gallery'?{x:-14.3,z:5}:{x:-11.2,z:-17.05};
    const goal=area==='ground'?{x:-10,z:-4}:area==='gallery'?{x:-14.3,z:-3}:{x:-6,z:-17.05};
    const a={id:'walking-test',seed:7,scale:1.42,radius:.56,...start,angle:0,walked:0,walkVelocity:0,gaitWeight:0,path:[],until:Infinity,intent:{storeId:null},sit:0};
    initBrowsing(a,0);a.walkSpeed=pace;sim.actors.set(a.id,a);
    if(area==='ground')sim.send(a,goal,'looking');
    else if(area==='gallery'){
      a.floorHeight=CAFE_FLOOR;a.upperVisit={visit:{},stops:[],index:0};sim.upper.walk(a,goal);
    }else{
      a.floorHeight=CAFE_FLOOR;a.cafeVisit={seat:{id:'test-seat'},mode:'seat',blocked:0};sim.cafe.walk(a,goal);
    }
    assert.ok(a.path.length,area+' has a clear test route');
    a.moving=true;const predicted=forecast(a,1),speed=walkingSpeed(a);let travelled=0;
    for(let i=0;i<30;i++){
      const before={...a};sim.advance(1/30,0);travelled+=distance(a,before);
      assert.ok(distance(a,before)<=speed/30+1e-8,'each frame respects the personal walking speed');
    }
    assert.ok(distance(a,predicted)<.025,area+' camera follows the actual pace');
    assert.ok(Math.abs(travelled-(speed-speed**2/4.8))<.025,area+' accelerates to the personal pace');
    assert.ok(Math.abs(a.walkVelocity-speed)<.01,area+' reaches cruising speed');
    assert.ok(Math.abs(a.walked-travelled)<1e-8,'feet follow distance travelled, including faster walks');
  }
});

test('walking ramps up, crosses waypoints at pace and brakes only at the destination',()=>{
  const a={id:'ramp',x:0,z:0,walked:0,walkSpeed:2.15,walkVelocity:0,moving:true,phase:'looking',path:[{x:0,z:3},{x:0,z:6}]};
  const predicted=forecast(a,6);let crossingSpeed=0,lastSpeed=0;
  assert.equal(a.walkVelocity,0,'forecast does not change the live actor');
  for(let i=0;i<240&&a.path.length;i++){
    if(distance(a,a.path[0])<.025){a.path.shift();if(a.path.length)crossingSpeed=a.walkVelocity;continue;}
    const before=a.walkVelocity,step=Math.min(distance(a,a.path[0]),walkingStep(a,.025));
    a.z+=step;a.walked+=step;lastSpeed=a.walkVelocity;
    assert.ok(a.walkVelocity-before<=2.4*.025+1e-8,'bounded acceleration');
    assert.ok(before-a.walkVelocity<=3*.025+1e-8,'bounded braking');
  }
  assert.equal(a.path.length,0);assert.ok(crossingSpeed>2.1,'no artificial stop at a navigation waypoint');
  assert.ok(lastSpeed<.3,'arrives at a slow pace instead of stopping at full speed');
  assert.ok(distance(a,predicted)<.025,'camera anticipates the same final stop');
});

test('a walker yields progressively to a person ahead and resumes when the way clears',()=>{
  const a={x:0,z:0,radius:.56,walkSpeed:2,walkVelocity:2,path:[{x:0,z:10}]};
  const b={x:0,z:2,radius:.56,moving:false};let slowed=false;
  // Inspect the approach before the collision solver needs to reject a probe.
  for(let i=0;i<30;i++){
    const before=a.walkVelocity,step=walkingStep(a,.025,undefined,pedestrianSpeed(a,[b],0));
    a.z+=step;slowed||=a.walkVelocity<1;
    assert.ok(before-a.walkVelocity<=.075+1e-8,'yielding decelerates smoothly');
    assert.ok(distance(a,b)>a.radius+b.radius+.045,'keeps body clearance while slowing');
  }
  assert.ok(slowed);const pausedPace=a.walkVelocity;
  walkingStep(a,.025,undefined,pedestrianSpeed(a,[],0));
  assert.ok(a.walkVelocity>pausedPace&&a.walkVelocity-pausedPace<=.06+1e-8,'resumes with acceleration');
  assert.equal(pedestrianSpeed(a,[{...b,floorHeight:5.85}],0),Infinity,'another floor cannot stop this walker');
});

test('a final step settles gently without sliding either foot into a neutral pose',()=>{
  assert.equal(gaitMotion({}),0,'a static figure needs no movement state');
  const a={seed:0,scale:1.42,walked:.46,moving:true,walkSpeed:1.6,gaitWeight:1};
  const feet=[-1,1].map(side=>actorFootPose(a,side));a.moving=false;
  updateGait(a,0,1/30);
  assert.ok(gaitMotion(a)>0&&gaitMotion(a)<1,'arms and body settle instead of snapping');
  for(let i=0;i<30;i++)updateGait(a,0,1/30);
  for(const [i,side]of[-1,1].entries()){
    const foot=actorFootPose(a,side);assert.equal(foot.z,feet[i].z);assert.ok(foot.lift<.001);
  }
  assert.equal(gaitMotion(a),0);
});

test('a small group of live arrivals visibly mixes leisurely and brisk walkers',()=>{
  const sim=new MallSimulation(makeLayout(stores)),stamp=new Date(0).toISOString();
  sim.observe({server_time:stamp,stores,events:[],visitors:Array.from({length:8},(_,i)=>({id:'web-live:'+i,store_id:null,entered_at:stamp,activity_at:stamp,seen_at:stamp}))});
  for(let i=0;i<40*30;i++)sim.advance(1/30,0);
  assert.equal(sim.people.length,8);
  const paces=sim.people.map(a=>a.walkSpeed);
  assert.ok(Math.min(...paces)<1.3,'the small group includes a leisurely walker');
  assert.ok(Math.max(...paces)>2,'the small group includes a brisk walker');
  assert.ok(Math.max(...paces)/Math.min(...paces)>1.6);
});

test('house staff have different measured walking speeds and retain them after a layout refresh',()=>{
  const layout=makeLayout(stores),staff=new MallStaff();staff.setLayout(layout);
  const speeds=new Map(staff.actors.map(a=>[a.id,walkingSpeed(a)])),measured=new Map();
  for(let i=0;i<40*30;i++){
    const before=new Map(staff.actors.map(a=>[a.id,{...a}]));staff.advance(1/30);
    for(const a of staff.actors){
      const speed=distance(a,before.get(a.id))*30;
      assert.ok(speed<=speeds.get(a.id)+1e-8,'staff movement remains continuous');
      measured.set(a.id,Math.max(measured.get(a.id)||0,speed));
    }
  }
  for(const [id,speed] of speeds)assert.ok(measured.get(id)>speed*.95,id+' reaches their own walking pace');
  assert.ok(Math.max(...measured.values())/Math.min(...measured.values())>1.35);
  staff.setLayout(makeLayout(stores));
  assert.deepEqual(new Map(staff.actors.map(a=>[a.id,walkingSpeed(a)])),speeds);
});

test('slow and brisk walkers keep planted feet still and produce footsteps in time with their steps',()=>{
  const counts=[];
  for(const pace of [1.05,1.6,2.15]){
    const a={id:'gait-test',seed:0,scale:1.42,walked:0,moving:true},tracker=new FootfallTracker();let contacts=0;
    tracker.update([a]);
    for(let i=0;i<30*5;i++){
      const previous=a.walked,phase=gaitPhase(a);a.walked+=pace/30;
      for(const side of [-1,1]){
        const before=footPose(phase,side,a.scale),after=footPose(gaitPhase(a),side,a.scale);
        if(before.planted&&after.planted)assert.ok(Math.abs(previous+before.z*a.scale-a.walked-after.z*a.scale)<1e-8,'a planted foot does not slide');
      }
      for(const contact of tracker.update([a])){
        assert.ok(footPose(contact.contactPhase,contact.side,a.scale).planted);contacts++;
      }
    }
    a.moving=false;assert.deepEqual(tracker.update([a]),[]);counts.push(contacts);
  }
  assert.ok(counts[0]<counts[1]&&counts[1]<counts[2],'faster walkers visibly and audibly take more steps');
});
