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
    if(containsLandscape(plaza,x,z,radius+4)||footprint.some(r=>containsLandscape(r,x,z,radius+20))||paving.some(r=>containsLandscape(r,x,z,radius+.8)))continue;
    trees.push({x,z,height,radius,seed});
  }
  const forests=[];
  for(let row=0;row<2;row++)for(let i=0;i<96;i++){
    const a=(i+random(i,row,10)*.7)*tau/96,seed=random(i,row,11),radius=extent+43+row*16+Math.sin(a*7+row)*5+seed*7;
    forests.push({x:center.x+Math.cos(a)*radius,z:center.z+Math.sin(a)*radius,height:5+seed*4.5,row,seed});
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
  return{center,site,footprint,paving,plaza,trees,forests,mountains,
    snow:{flakes,sheltered,bounds:snowBounds,top:24,clearance,wind:{x:1.7,z:-.65},sway:.24}};
}

export function snowPosition(snow,flake,time){
  const y=snow.top-((flake.phase+time*(.55+flake.seed*.5))%snow.top),fall=1-y/snow.top;
  return{x:flake.x+snow.wind.x*fall+Math.sin(time*.4+flake.seed*31)*snow.sway,
    y,z:flake.z+snow.wind.z*fall+Math.cos(time*.31+flake.seed*23)*snow.sway};
}
