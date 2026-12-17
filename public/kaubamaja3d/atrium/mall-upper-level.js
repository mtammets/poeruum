import {buildingShell} from './mall-shell.js';
import {CAFE_FLOOR} from './mall-cafe-layout.js';
import {mergeRoofEdges,roofWallDivisions} from './mall-roof-layout.js';
import {CAFE_ATRIUM_TOP,cafeAtriumHeight,cafeAtriumWallSegments,cafeClerestoryWalls} from './mall-cafe-atrium.js';

export const UPPER_BASE=5.48, UPPER_TOP=CAFE_FLOOR+5.6;

// The upper curtain wall encloses the complete joined building, including
// every wing and the cafe deck. It has no ground-floor doorway gap.
export function buildUpperLevel(layout,{box,glassPanel}){
  const shell=buildingShell(layout,{upper:true}),panes=[],walls=mergeRoofEdges(shell.walls.flatMap(w=>cafeAtriumWallSegments(w,layout.cafe)));
  const clerestory=mergeRoofEdges(cafeClerestoryWalls(layout));
  for(const wall of [...walls,...clerestory]){
    const base=clerestory.includes(wall)?UPPER_TOP:UPPER_BASE;
    const topAt=along=>wall.raised?cafeAtriumHeight(layout.cafe,wall.axis==='x'?wall.line:along):UPPER_TOP;
    const top=topAt((wall.start+wall.end)/2);
    if(Math.max(topAt(wall.start),topAt(wall.end))<=base+.02)continue;
    const length=wall.end-wall.start,angle=wall.axis==='x'?0:Math.PI/2;
    const front=wall.axis==='x'&&wall.line===layout.entrance.z;
    const divisions=roofWallDivisions(layout,wall),column=axis=>Math.min(length*.4,front?.06:axis.primary?.16:.07);
    const point=along=>({x:wall.axis==='x'?along:wall.line,z:wall.axis==='x'?wall.line:along});
    const slope=(topAt(wall.end)-topAt(wall.start))/length;
    const piece=(along,y,w,h,d,color,offset=0,rx=0)=>{
      const p=point(along);box(p.x+wall.nx*offset,y,p.z+wall.nz*offset,w,h,d,color,angle,rx);
    };
    const center=(wall.start+wall.end)/2;
    piece(center,base+.055,length+.08,.11,.2,'ink');
    // The roof's perimeter member closes the wall head. A separate cap here
    // would create a second outline and leave intersecting faces at the eaves.
    piece(center,base+.13,length,.025,.22,'brass');
    if(wall.raised){
      const h=UPPER_TOP;if(h>base+.2&&h<Math.min(topAt(wall.start),topAt(wall.end))-.25)piece(center,h,length,.055,.17,'ink');
    }else if(!front)piece(center,top-.9,length,.055,.12,'ink');
    for(const axis of divisions){
      const along=axis.value,localTop=topAt(along);if(localTop<base+.02)continue;
      piece(along,(base+localTop)/2,column(axis),localTop-base,front?.09:axis.primary?.24:.12,'ink');
      if(!front&&axis.primary&&localTop>base+.12)piece(along,(base+localTop)/2,.018,localTop-base-.12,.018,'brass',.13);
    }
    for(let i=0;i<divisions.length-1;i++){
      let start=divisions[i].value+column(divisions[i])/2,end=divisions[i+1].value-column(divisions[i+1])/2;
      const low=base+.11;
      let h0=topAt(start)-.11,h1=topAt(end)-.11;
      if(Math.max(h0,h1)<=low||end<=start)continue;
      if(h0<low){start+=(end-start)*(low-h0)/(h1-h0);h0=low;}
      if(h1<low){end=start+(end-start)*(h0-low)/(h0-h1);h1=low;}
      const p=point((start+end)/2),width=end-start,height=Math.max(h0,h1)-low;
      const a=point(start),b=point(end),points=Math.abs(slope)>.0001?[[a.x,low,a.z],[b.x,low,b.z],[b.x,h1,b.z],[a.x,h0,a.z]]:null;
      const y=(low+Math.max(h0,h1))/2;
      glassPanel(p.x,y,p.z,width,height,angle,'upper',0,points);
      panes.push({...p,y,width,height,angle,wall,points});
    }
  }
  return{base:UPPER_BASE,top:UPPER_TOP,walls,panes,clerestory,atriumTop:CAFE_ATRIUM_TOP};
}
