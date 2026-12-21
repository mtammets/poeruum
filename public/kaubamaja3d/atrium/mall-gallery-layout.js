import {productLabelSize} from './mall-product-labels.js';

// Display coordinates are the photograph plane, not the wall centre. Scene
// visitors' eyes are around 2.3 units high; a single row shares that datum.
export const GALLERY_CENTER=2.35;
export const FRAME_EDGE=.035;
export const FRAME_DEPTH=.056;
export const FRAME_CLEARANCE=.012;
export const WALL_SKIM=.012;
const ratio=.9,gap=.24;
const world=(s,x,z)=>({x:s.x+Math.cos(s.angle)*x+Math.sin(s.angle)*z,z:s.z-Math.sin(s.angle)*x+Math.cos(s.angle)*z});

export function galleryWalls(shop){
  if(shop.corner)return shop.corner.walls.filter(w=>!w.glass).map((w,i)=>({
    id:i?'west':'rear',x:(w.axis==='x'?(w.start+w.end)/2:w.line)-shop.x,
    z:(w.axis==='x'?w.line:(w.start+w.end)/2)-shop.z,
    length:w.end-w.start-1.2,rotation:Math.atan2(w.normal[0],w.normal[1]),thickness:.22,direction:w.axis==='z'?-1:1,
  }));
  return[
    {id:'rear',x:0,z:-shop.depth,length:5.6,rotation:0,thickness:.22},
    ...[-1,1].map(side=>({id:side<0?'left':'right',x:side*3.18,z:-(shop.depth+.1)/2,
      length:Math.max(.5,shop.depth-1.8),rotation:-side*Math.PI/2,thickness:.18})),
  ];
}

function columns(wall,width){return Math.max(0,Math.floor((wall.length+gap+1e-8)/(width+2*FRAME_EDGE+gap)));}
function grid(walls,count,singleRowMinimum=1.02){
  let chosen;
  for(let rows=1;rows<=4;rows++){
    let verticalLow=0,verticalHigh=1.62;
    if(rows>1)for(let i=0;i<32;i++){
      const width=(verticalLow+verticalHigh)/2,label=productLabelSize(width);
      const stack=width/ratio+2*FRAME_EDGE+label.gap+label.height;
      if(stack*rows+(rows-1)*gap<=3.8)verticalLow=width;else verticalHigh=width;
    }
    const largest=rows===1?1.62:verticalLow;
    let low=.02,high=largest;
    for(let i=0;i<32;i++){
      const width=(low+high)/2,capacity=walls.reduce((sum,w)=>sum+columns(w,width)*rows,0);
      if(capacity>=count)low=width;else high=width;
    }
    chosen={rows,width:low,height:low/ratio};
    // Use the available solid walls before introducing a second row. Dense
    // catalogues still keep every product, with one consistent frame size.
    if(low>=Math.min(rows===1?singleRowMinimum:1.02,largest)-.001)break;
  }
  return chosen;
}

export function shopGallery(shop){
  const products=shop.products||[];if(!products.length)return[];
  const walls=galleryWalls(shop).filter((_,i)=>shop.corner||products.length>6||i===0);
  // The long L-shaped gallery can keep 20–22 products at eye level with a
  // modestly smaller frame. The regular-room threshold split it into two
  // rows even though a single row still had ample, readable wall space.
  const {rows,width,height}=grid(walls,products.length,shop.corner ? .9 : 1.02),pitch=width+2*FRAME_EDGE+gap;
  const total=walls.reduce((sum,w)=>sum+w.length,0);
  const allocations=walls.map(w=>({wall:w,capacity:columns(w,width)*rows,count:0,ideal:products.length*w.length/total}));
  for(let i=0;i<products.length;i++){
    const next=allocations.filter(a=>a.count<a.capacity).sort((a,b)=>(b.ideal-b.count)-(a.ideal-a.count))[0];
    if(!next)throw Error('Product gallery exceeds available wall space');
    next.count++;
  }
  const frames=[];
  for(const {wall,count} of allocations){
    if(!count)continue;
    const label=productLabelSize(width),caption=label.gap+label.height;
    const cols=Math.ceil(count/rows),usedRows=Math.ceil(count/cols),step=height+2*FRAME_EDGE+caption+gap;
    const nx=Math.sin(wall.rotation),nz=Math.cos(wall.rotation),mount=wall.thickness/2+WALL_SKIM+FRAME_CLEARANCE+FRAME_DEPTH;
    for(let i=0;i<count;i++){
      const row=Math.floor(i/cols),inRow=Math.min(cols,count-row*cols),along=(i%cols-(inRow-1)/2)*pitch*(wall.direction||1);
      const x=wall.x+nz*along+nx*mount,z=wall.z-nx*along+nz*mount;
      const rotation=wall.rotation+shop.angle;
      let sx=x+nx*(shop.corner?1.95:1.4),sz=z+nz*(shop.corner?1.95:1.4);
      if(!shop.corner){sx=Math.max(-2.44,Math.min(2.44,sx));sz=Math.max(-shop.depth+.8,Math.min(-.9,sz));}
      const spot=world(shop,sx,sz);
      frames.push({product:products[frames.length],...world(shop,x,z),localX:x,localZ:z,
        y:(usedRows===1?GALLERY_CENTER:2.55+caption/2)+(row-(usedRows-1)/2)*step,
        rotation,localRotation:wall.rotation,width,height,wall:wall.id,
        spot:{...spot,angle:Math.atan2(x-sx,z-sz)+shop.angle}});
    }
  }
  return frames;
}
