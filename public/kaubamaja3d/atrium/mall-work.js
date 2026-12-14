import {smooth} from './mall-leisure.js';
export const workStation={x:-.65,z:-1.85,angle:Math.PI};
export const workTasks=['measure','hammer','assemble'];
// Tools and both hands share the same local coordinates. The short neutral
// pose between jobs puts a tool back before another one is picked up.
export function workPose(actor,time){
  if(actor.phase!=='working')return null;
  const age=Math.max(0,time-(actor.workStarted??time)),taskIndex=Math.floor(age/10)%3,elapsed=age%10;
  const amount=smooth(elapsed/.8)*smooth((10-elapsed)/.7),task=workTasks[taskIndex];
  let left={x:-.31,y:1.02,z:.54},right={x:.3,y:1.02,z:.54},rotation=0,impact=null;
  if(task==='measure'){
    left.x=-.12-.25*smooth(elapsed/2.5);right.x=.12+.2*smooth(elapsed/2.5);
  }else if(task==='hammer'){
    const cycle=elapsed/1.65,f=cycle%1,stroke=f<.4?1-smooth(f/.4):f<.53?smooth((f-.4)/.13):1;
    rotation=.35+(Math.PI-.35)*stroke;right={x:.18,y:1.26+.1*(1-stroke),z:.3+.26*stroke};
    left={x:-.23,y:1.02,z:.56};if(amount>.95&&f>=.53)impact=Math.floor(age/30)+':'+Math.floor(cycle);
  }else{
    right={x:.13,y:1.24+.012*Math.sin(elapsed*8),z:.55};rotation=Math.sin(elapsed*8)*.16;
    left={x:-.22,y:1.02,z:.55};
  }
  const surface=(1.51-.148)/(actor.scale||1.45)+.1075,offsetY=surface-1.02;
  const hand=(p,side)=>({x:side*.31+(p.x-side*.31)*amount,y:.78+(p.y+offsetY-.78)*amount,z:p.z*amount});
  return{task,amount,left:hand(left,-1),right:hand(right,1),rotation,impact};
}
