const sequence=[['off',12],['wood',36],['off',10],['coffers',36],['off',12],['sky',48],['off',14],['sunset',40],['off',10]];
export const CEILING_CYCLE=sequence.reduce((sum,entry)=>sum+entry[1],0);
export const CEILING_SCENES=['off','wood','coffers','sky','sunset'];
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function coordinatedCeilingFrame(time,cycle){
  const index=((cycle%4)+4)%4,progress=smooth((time-.5)/5);
  return{scene:CEILING_SCENES[index+1],index,level:progress,progress,leaving:false,coordinated:true};
}
export function ceilingFrame(seconds){
  let time=((seconds%CEILING_CYCLE)+CEILING_CYCLE)%CEILING_CYCLE;
  for(const [scene,duration] of sequence){
    if(time>=duration){time-=duration;continue;}
    if(scene==='off')return{scene,index:-1,level:0,progress:0,leaving:false,age:time,duration};
    const transition=scene==='wood'||scene==='coffers'?6:8,leaving=time>duration-transition;
    const progress=Math.min(1,time/transition,(duration-time)/transition);
    return{scene,index:CEILING_SCENES.indexOf(scene)-1,level:smooth(progress),progress,leaving,age:time,duration};
  }
}
