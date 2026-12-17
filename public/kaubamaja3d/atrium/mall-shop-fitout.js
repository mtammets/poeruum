import {FRAME_EDGE,FRAME_DEPTH,WALL_SKIM} from './mall-gallery-layout.js';

export const SHOP_FINISH=Object.freeze({floor:.14,skirtingTop:.37,corniceBottom:4.94,ceiling:5.185});

// Every wall uses the same floor, skirting and ceiling datums. Cornices reach
// the ceiling soffit; the thin base is seated on the finished floor.
export function buildFinishedWall(w,{box,materials}){
  const {x,z,length,normal,thickness=.22}=w,angle=Math.atan2(normal[0],normal[1]);
  const face=thickness/2+WALL_SKIM;
  box(x,2.65,z,length,5.15,thickness,materials.wall,angle);
  // The skim also covers flush structural posts at the wall ends, avoiding
  // coincident painted and metal faces along the interior jamb.
  box(x+normal[0]*(thickness/2+WALL_SKIM/2),2.65,z+normal[1]*(thickness/2+WALL_SKIM/2),length,5.15,WALL_SKIM,materials.wall,angle);
  const part=(offset,y,h,depth,c,shorten=0)=>{
    const reach=offset-face+depth/2;
    const start=(w.trimStart||0)+(w.joinStart?reach:0),end=(w.trimEnd||0)+(w.joinEnd?reach:0),along=(start-end)/2;
    box(x+normal[1]*along+normal[0]*offset,y,z-normal[0]*along+normal[1]*offset,length-start-end-shorten,h,depth,c,angle);
  };
  part(face+.0275,(SHOP_FINISH.floor+SHOP_FINISH.skirtingTop)/2,SHOP_FINISH.skirtingTop-SHOP_FINISH.floor,.055,materials.trim);
  part(face+.03,SHOP_FINISH.skirtingTop+.009,.018,.065,materials.frame);
  part(face+.04,5.075,.22,.08,materials.cornice);
  part(face+.075,4.958,.014,.15,materials.frame);
  part(face+.06,4.977,.025,.12,materials.cornice);
  part(face+.105,4.943,.016,.045,'cream',.2);
}

// Small, four-sided frames expose a real edge and a recessed print. The
// mounting back and print occupy separate planes so neither flickers.
export function buildProductFrame(f,{box,materials}){
  const nx=Math.sin(f.localRotation),nz=Math.cos(f.localRotation),angle=f.localRotation;
  const part=(along,up,depth,w,h,d,c)=>box(f.localX+nz*along+nx*depth,f.y+up,f.localZ-nx*along+nz*depth,w,h,d,c,angle);
  part(0,0,-FRAME_DEPTH+.01,f.width+2*FRAME_EDGE,f.height+2*FRAME_EDGE,.02,materials.backing);
  for(const side of[-1,1]){
    part(side*(f.width+FRAME_EDGE)/2,0,-.018,FRAME_EDGE,f.height+2*FRAME_EDGE,.052,materials.frame);
    part(0,side*(f.height+FRAME_EDGE)/2,-.018,f.width,FRAME_EDGE,.052,materials.frame);
  }
}

export function finishShopColumn(x,z,{box,materials}){
  // The cafe support inside the ceramic shop continues into the slab. A
  // small capital makes its ceiling connection legible from the low shots.
  box(x,.23,z,.48,.18,.48,materials.trim);
  box(x,.328,z,.48,.016,.48,materials.frame);
  box(x,SHOP_FINISH.ceiling-.07,z,.6,.14,.6,materials.cornice);
  box(x,SHOP_FINISH.ceiling-.1525,z,.5,.025,.5,materials.frame);
}
