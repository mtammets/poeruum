import {buildingShell} from './mall-shell.js';
import {CAFE_FLOOR} from './mall-cafe-layout.js';

export const UPPER_BASE=5.48, UPPER_TOP=CAFE_FLOOR+5.6;

// The upper curtain wall encloses the complete joined building, including
// every wing and the cafe deck. It has no ground-floor doorway gap.
export function buildUpperLevel(layout,{box,glassPanel}){
  const shell=buildingShell(layout,{upper:true}),panes=[];
  for(const wall of shell.walls){
    const length=wall.end-wall.start,angle=wall.axis==='x'?0:Math.PI/2;
    const front=wall.axis==='x'&&wall.line===layout.entrance.z,column=front?.04:.095;
    const point=along=>({x:wall.axis==='x'?along:wall.line,z:wall.axis==='x'?wall.line:along});
    const piece=(along,y,w,h,d,color,offset=0)=>{
      const p=point(along);box(p.x+wall.nx*offset,y,p.z+wall.nz*offset,w,h,d,color,angle);
    };
    const center=(wall.start+wall.end)/2;
    piece(center,UPPER_BASE+.055,length+.08,.11,.2,'ink');
    piece(center,UPPER_TOP-(front?.03:.11),length+.08,front?.06:.22,front?.09:.24,'ink');
    piece(center,UPPER_TOP+.015,length+.12,.035,.28,'brass');
    piece(center,UPPER_BASE+.13,length,.025,.22,'brass');
    if(!front)piece(center,UPPER_TOP-.9,length,.055,.12,'ink');
    const count=Math.max(1,Math.ceil(length/3.8)),bay=length/count;
    const divisions=front?[wall.start,...[-12.5,-4.25,4.25,12.5].filter(x=>x>wall.start+.01&&x<wall.end-.01),wall.end]:Array.from({length:count+1},(_,i)=>wall.start+i*bay);
    for(const along of divisions){
      piece(along,(UPPER_BASE+UPPER_TOP)/2,column,UPPER_TOP-UPPER_BASE,front?.06:.14,'ink');
      if(!front)piece(along,(UPPER_BASE+UPPER_TOP)/2,.018,UPPER_TOP-UPPER_BASE-.12,.018,'brass',.08);
    }
    for(let i=0;i<divisions.length-1;i++){
      const p=point((divisions[i]+divisions[i+1])/2),width=divisions[i+1]-divisions[i]-column,height=UPPER_TOP-UPPER_BASE-.22;
      glassPanel(p.x,(UPPER_BASE+UPPER_TOP)/2-.025,p.z,width,height,angle,'upper');
      panes.push({...p,width,height,angle,wall});
    }
  }
  return{base:UPPER_BASE,top:UPPER_TOP,walls:shell.walls,panes};
}
