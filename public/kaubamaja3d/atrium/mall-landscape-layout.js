import {distanceToParkPath} from './mall-park-layout.js';
import {UPPER_TOP} from './mall-upper-level.js';
import {CAFE_ATRIUM_TOP,cafeAtriumBounds} from './mall-cafe-atrium.js';
const tau=Math.PI*2;
export const containsLandscape=(r,x,z,pad=0)=>x>=r.x0-pad&&x<=r.x1+pad&&z>=r.z0-pad&&z<=r.z1+pad;
const random=(x,z,salt=0)=>{
  let n=(Math.imul(Math.round(x*100),374761393)+Math.imul(Math.round(z*100),668265263)+salt*69069)|0;
  n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296;
};

// Positions belong to the site, independent of the current shot or visitor.
export function makeNordicLandscape(layout){
  const footprint=[...layout.shell.rectangles,...layout.upper.shell.rectangles];
  const site={x0:Math.min(...footprint.map(r=>r.x0))-9,x1:Math.max(...footprint.map(r=>r.x1))+9,
    z0:Math.min(...footprint.map(r=>r.z0))-9,z1:Math.max(29,layout.front+7)};
  const center={x:(site.x0+site.x1)/2,z:(site.z0+site.z1)/2},extent=Math.max(site.x1-site.x0,site.z1-site.z0)/2;
  const plaza={x0:-18,x1:18,z0:layout.entrance.z-1,z1:site.z1+15};
  const paving=layout.exterior?.navigation.paved||[...layout.shell.rectangles.map(r=>({x0:r.x0-3.35,x1:r.x1+3.35,z0:r.z0-3.35,z1:r.z1+3.35})),plaza];
  const trees=[];
  // An open snowfield separates the glass from a few distant, tall spruces.
  // This is a fixed site clearance, so the backdrop stays calm in every shot.
  for(let gx=Math.floor((site.x0-25)/14);gx<Math.ceil((site.x1+25)/14);gx++)for(let gz=Math.floor((site.z0-25)/14);gz<Math.ceil((site.z1+25)/14);gz++){
    if(random(gx,gz,3)<.52)continue;
    const seed=random(gx,gz,4),x=gx*14+(random(gx,gz,5)-.5)*5,z=gz*14+(random(gx,gz,6)-.5)*5,height=9.5+seed*4.5,radius=height*.2;
    if(layout.exterior?.park?.paths.some(p=>distanceToParkPath(p,x,z)<p.width/2+radius+1)||containsLandscape(plaza,x,z,radius+4)||footprint.some(r=>containsLandscape(r,x,z,radius+20))||paving.some(r=>containsLandscape(r,x,z,radius+.8)))continue;
    trees.push({x,z,height,radius,seed});
  }
  const forests=[];
  // Unequal woodland groups leave broad openings. The backdrop no longer
  // reads as two evenly spaced rings of identical decorative trees.
  for(let row=0;row<2;row++)for(let group=0;group<13;group++){
    const a=(group+random(group,row,10)*.6)*tau/13+row*.16;
    const radius=extent+46+row*18+Math.sin(a*7+row)*5;
    const gx=center.x+Math.cos(a)*radius,gz=center.z+Math.sin(a)*radius;
    for(let i=0,count=6+Math.floor(random(group,row,12)*5);i<count;i++){
      const seed=random(group*17+i,row,11),angle=i*2.399+group,r=Math.sqrt(random(group*19+i,row,14))*8;
      const x=gx+Math.cos(angle)*r,z=gz+Math.sin(angle)*r;
      if(layout.exterior?.park?.paths.some(p=>distanceToParkPath(p,x,z)<p.width/2+2))continue;
      forests.push({x,z,height:3.4+seed*6.2,row,seed});
    }
  }
  const mountains=[{radius:extent+70,height:20,color:'#27354a',snow:'#4c566e',seed:1.7},
    {radius:extent+113,height:32,color:'#3b425b',snow:'#5c627b',seed:3.2},
    {radius:extent+157,height:45,color:'#4b4d65',snow:'#68637a',seed:4.7}];
  const sheltered=[...footprint,{x0:-5.2,x1:5.2,z0:layout.entrance.z-1,z1:layout.entrance.z+4.4}];
  const snowBounds={x0:site.x0-18,x1:site.x1+18,z0:site.z0-18,z1:site.z1+18};
  const area=(snowBounds.x1-snowBounds.x0)*(snowBounds.z1-snowBounds.z0),count=Math.min(4400,Math.max(1400,Math.round(area*.24))),flakes=[];
  // The full falling path fits in this clearance, including wind and sway.
  const clearance=2.6;
  for(let i=0;i<count*3&&flakes.length<count;i++){
    const x=snowBounds.x0+random(i,17,21)*(snowBounds.x1-snowBounds.x0),z=snowBounds.z0+random(i,23,22)*(snowBounds.z1-snowBounds.z0);
    if(sheltered.some(r=>containsLandscape(r,x,z,clearance)))continue;
    const seed=random(i,29,23);flakes.push({x,z,phase:random(i,31,24)*24,seed,size:.045+random(i,37,25)*.065});
  }
  // Snow above the glass remains outside: its entire path ends above the roof.
  const roof=layout.upper.shell.rectangles,overhead=[],roofBounds={x0:Math.min(...roof.map(r=>r.x0)),x1:Math.max(...roof.map(r=>r.x1)),z0:Math.min(...roof.map(r=>r.z0)),z1:Math.max(...roof.map(r=>r.z1))};
  const roofCount=Math.min(600,Math.round((roofBounds.x1-roofBounds.x0)*(roofBounds.z1-roofBounds.z0)*.16)),atrium=cafeAtriumBounds(layout.cafe),snowTop=CAFE_ATRIUM_TOP+10;
  for(let i=0;i<roofCount*4&&overhead.length<roofCount;i++){
    const x=roofBounds.x0+random(i,41,31)*(roofBounds.x1-roofBounds.x0),z=roofBounds.z0+random(i,43,32)*(roofBounds.z1-roofBounds.z0);
    if(!roof.some(r=>containsLandscape(r,x,z)))continue;
    const bottom=(containsLandscape(atrium,x,z,clearance)?CAFE_ATRIUM_TOP:UPPER_TOP)+.35;
    overhead.push({x,z,bottom,phase:random(i,47,33)*(snowTop-bottom),seed:random(i,49,34),size:.045+random(i,53,35)*.065});
  }
  return{center,site,footprint,paving,plaza,trees,forests,mountains,
    snow:{flakes,overhead,sheltered,bounds:snowBounds,top:snowTop,clearance,wind:{x:1.7,z:-.65},sway:.24}};
}

export function snowPosition(snow,flake,time){
  const bottom=flake.bottom||0,span=snow.top-bottom,y=snow.top-((flake.phase+time*(.55+flake.seed*.5))%span),fall=(snow.top-y)/span;
  return{x:flake.x+snow.wind.x*fall+Math.sin(time*.4+flake.seed*31)*snow.sway,
    y,z:flake.z+snow.wind.z*fall+Math.cos(time*.31+flake.seed*23)*snow.sway};
}
