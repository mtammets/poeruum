import {smooth} from './mall-leisure.js';
export const workStation={x:-.65,z:-1.85,angle:Math.PI};
export const workTasks=['measure','hammer','assemble'];
function elbow(hand,side,amount){
  const shoulder={x:side*.195,y:1.245,z:0},delta={x:hand.x-shoulder.x,y:hand.y-shoulder.y,z:hand.z},length=Math.hypot(delta.x,delta.y,delta.z);
  const axis={x:delta.x/length,y:delta.y/length,z:delta.z/length},guide={x:side*.13,y:-.3,z:-.05};
  const projection=guide.x*axis.x+guide.y*axis.y+guide.z*axis.z;
  const bend={x:guide.x-axis.x*projection,y:guide.y-axis.y*projection,z:guide.z-axis.z*projection};
  const radius=Math.sqrt(Math.max(0,.35**2-(length/2)**2))/Math.hypot(bend.x,bend.y,bend.z);
  const target={x:(shoulder.x+hand.x)/2+bend.x*radius,y:(shoulder.y+hand.y)/2+bend.y*radius,z:hand.z/2+bend.z*radius};
  return{x:side*.31+(target.x-side*.31)*amount,y:1.035+(target.y-1.035)*amount,z:-.02+(target.z+.02)*amount};
}
// Tools and both hands share the same local coordinates. The short neutral
// pose between jobs puts a tool back before another one is picked up.
export function workPose(actor,time){
  if(actor.phase!=='working')return null;
  const age=Math.max(0,time-(actor.workStarted??time)),taskIndex=Math.floor(age/10)%3,elapsed=age%10;
  const amount=smooth(elapsed/.8)*smooth((10-elapsed)/.7),task=workTasks.includes(actor.workTask)?actor.workTask:workTasks[taskIndex];
  // Match the plank and fastener in mall-interior.js, including person scale.
  const scale=actor.scale||1.45,plank=(1.49-.148)/scale+.1075,surface=(1.5165-.148)/scale+.1075;
  const targetX=.28/scale,targetZ=.82/scale;
  let left={x:-.23,y:plank+.033,z:targetZ},right={x:.3,y:plank+.065,z:targetZ-.04},rotation=0,impact=null;
  if(task==='measure'){
    left={x:-.12-.25*smooth(elapsed/2.5),y:right.y,z:right.z};right.x=.12+.2*smooth(elapsed/2.5);
  }else if(task==='hammer'){
    const cycle=elapsed/1.65,f=cycle%1,lift=f<.4?smooth(f/.4):f<.53?1-smooth((f-.4)/.13):0;
    // At impact the handle points forward and the circular face points down.
    rotation=Math.PI/2-lift*(Math.PI/2-.2);
    right={x:targetX,y:surface+.08+.20*lift,z:targetZ-.24+.15*lift};
    if(amount>.95&&f>=.53)impact=Math.floor(age/30)+':'+Math.floor(cycle);
  }else{
    right={x:targetX,y:surface+.205,z:targetZ};rotation=Math.sin(elapsed*5)*.8;
  }
  const hand=(p,side)=>({x:side*.31+(p.x-side*.31)*amount,y:.78+(p.y-.78)*amount,z:p.z*amount});
  left=hand(left,-1);right=hand(right,1);
  return{task,amount,left,right,leftElbow:elbow(left,-1,amount),rightElbow:elbow(right,1,amount),rotation,impact,pitch:.14*amount};
}
