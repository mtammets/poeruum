export const INTERIOR_SHOW_SECONDS=42;
export const INTERIOR_SHOW_VERSION='poeruum-interior-v7';
const clamp=n=>Math.max(0,Math.min(1,n));
export const showEase=n=>{const t=clamp(n);return t*t*t*(t*(t*6-15)+10);};

// Every surface uses the same clock. There are no local opacity pulses or
// black end frames: the rest controller owns the only final dissolve.
export function interiorShowFrame(seconds){
  const t=Math.max(0,Math.min(INTERIOR_SHOW_SECONDS,seconds));
  return{time:t,sketch:showEase(t/3.6),material:showEase((t-3.1)/3.3),
    travel:showEase((t-5)/7),invitation:showEase((t-11)/1.1),
    brand:showEase((t-18)/1.4),open:showEase((t-23.4)/.9),
    address:showEase((t-27.2)/.9),city:showEase((t-31)/2.2),
    chapter:t<18?'architecture':t<31?'brand':'city',
    ended:t>=INTERIOR_SHOW_SECONDS};
}

export function interiorShowZones(plan){
  const zones=[];
  for(const edge of plan.edges){
    const previous=zones.at(-1),wall=edge.wall;
    if(previous&&previous.axis===wall.axis&&Math.abs(previous.line-wall.line)<1e-5&&previous.direction===edge.direction){previous.length+=edge.length;continue;}
    zones.push({offset:edge.offset,length:edge.length,axis:wall.axis,line:wall.line,direction:edge.direction});
  }
  return zones.map((zone,index)=>({...zone,index,aspect:zone.length/(plan.panes[0]?.height||5.75),
    // Five broad viewing surfaces carry the message. The return walls behind
    // the café shelving continue the architecture without obscured duplicate copy.
    copy:zone.length>=20&&(zone.axis==='x'||Math.abs(zone.line)>30)||zone.axis==='x'&&zone.line<0&&zone.length>15}));
}
