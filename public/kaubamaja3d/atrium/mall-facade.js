// Exterior cladding follows the actual building perimeter, including every wing.
// It sits outside the existing walls so the shop interiors keep their finishes.
import {toWorld,toLocal} from './mall-layout.js';

export function facadeClearance(layout,wall){
  // Shell lines run through the structural walls. Facing boutiques can be
  // only 22 cm apart: the cladding must stay in its own half of that gap.
  return layout.shell.walls.reduce((limit,other)=>{
    if(other===wall||other.axis!==wall.axis||other.nx!==-wall.nx||other.nz!==-wall.nz||Math.min(other.end,wall.end)<=Math.max(other.start,wall.start)+.001)return limit;
    const distance=(other.line-wall.line)*-(wall.axis==='x'?wall.nz:wall.nx);
    return distance>0?Math.min(limit,Math.max(0,distance/2-.012)):limit;
  },Infinity);
}

export function corridorGlassSides(layout,shop){
  return[-1,1].filter(side=>{
    if(shop.gallery.some(frame=>frame.localX*side>2.9))return false;
    // The passages run just outside these shop sides, across a narrow reveal.
    const point=toWorld(shop,side*3.83,-shop.depth/2);
    return layout.floors.some(f=>f.kind==='connector'&&Math.abs(point.x-f.x)<f.w/2&&Math.abs(point.z-f.z)<f.d/2);
  });
}

const snap=value=>Math.round(value*1e6)/1e6;
function corniceBand(layout,inner,outer,y,height){
  const expand=(r,d)=>({x0:snap(r.x0-d),x1:snap(r.x1+d),z0:snap(r.z0-d),z1:snap(r.z1+d)});
  const outside=layout.shell.rectangles.map(r=>expand(r,outer));
  const inside=layout.shell.rectangles.map(r=>expand(r,inner));
  // Meet the full 9.7 m canopy precisely, keeping its opening and crest clear.
  inside.push({x0:-4.85,x1:4.85,z0:snap(layout.entrance.z-.02),z1:snap(layout.entrance.z+outer+.02)});
  const edges=[...outside,...inside];
  const xs=[...new Set(edges.flatMap(r=>[r.x0,r.x1]))].sort((a,b)=>a-b);
  const zs=[...new Set(edges.flatMap(r=>[r.z0,r.z1]))].sort((a,b)=>a-b);
  const xi=new Map(xs.map((x,i)=>[x,i])),zi=new Map(zs.map((z,i)=>[z,i]));
  const width=xs.length-1,depth=zs.length-1,filled=new Uint8Array(width*depth);
  function fill(rectangles,value){
    for(const r of rectangles)for(let z=zi.get(r.z0);z<zi.get(r.z1);z++){
      filled.fill(value,z*width+xi.get(r.x0),z*width+xi.get(r.x1));
    }
  }
  fill(outside,1);fill(inside,0);
  const occupied=(x,z)=>x>=0&&x<width&&z>=0&&z<depth&&filled[z*width+x];
  const positions=[],bottom=y-height/2,top=y+height/2;
  const quad=(a,b,c,d)=>positions.push(...a,...b,...c,...a,...c,...d);
  function runs(count,predicate,draw){
    let start=-1;
    for(let i=0;i<=count;i++){
      if(i<count&&predicate(i)){if(start<0)start=i;}
      else if(start>=0){draw(start,i);start=-1;}
    }
  }
  // Form one closed solid from the union. Shared corners have no overlapping
  // boxes or end caps; narrow recesses join cleanly when their offsets meet.
  for(let z=0;z<depth;z++){
    runs(width,x=>occupied(x,z),(a,b)=>{
      quad([xs[a],top,zs[z]],[xs[a],top,zs[z+1]],[xs[b],top,zs[z+1]],[xs[b],top,zs[z]]);
      quad([xs[a],bottom,zs[z]],[xs[b],bottom,zs[z]],[xs[b],bottom,zs[z+1]],[xs[a],bottom,zs[z+1]]);
    });
    runs(width,x=>occupied(x,z)&&!occupied(x,z-1),(a,b)=>
      quad([xs[a],bottom,zs[z]],[xs[a],top,zs[z]],[xs[b],top,zs[z]],[xs[b],bottom,zs[z]]));
    runs(width,x=>occupied(x,z)&&!occupied(x,z+1),(a,b)=>
      quad([xs[a],bottom,zs[z+1]],[xs[b],bottom,zs[z+1]],[xs[b],top,zs[z+1]],[xs[a],top,zs[z+1]]));
  }
  for(let x=0;x<width;x++){
    runs(depth,z=>occupied(x,z)&&!occupied(x-1,z),(a,b)=>
      quad([xs[x],bottom,zs[a]],[xs[x],bottom,zs[b]],[xs[x],top,zs[b]],[xs[x],top,zs[a]]));
    runs(depth,z=>occupied(x,z)&&!occupied(x+1,z),(a,b)=>
      quad([xs[x+1],bottom,zs[a]],[xs[x+1],top,zs[a]],[xs[x+1],top,zs[b]],[xs[x+1],bottom,zs[b]]));
  }
  return positions;
}

export function buildFacade(layout,{box,band}){
  const glassSides=new Map(layout.shops.map(shop=>[shop.id,{shop,sides:corridorGlassSides(layout,shop)}]));
  const stone=['#aaa89c','#b6b2a5','#a4a599'],joint='#23343b',metal='#324740',bronze='#a88e60';
  const profiles=[
    {inner:0,outer:.35,y:5.02,h:.68,color:'#77886e'},
    {inner:0,outer:.38,y:5.4,h:.08,color:'#b6b090'},
    {inner:.35,outer:.39,y:5.445,h:.025,color:'#c3a775'},
    {inner:.34,outer:.39,y:4.665,h:.035,color:'#f4d8a1'},
    {inner:.34,outer:.38,y:4.78,h:.025,color:'#c3a775'},
  ];
  for(const p of profiles)band(corniceBand(layout,p.inner,p.outer,p.y,p.h),p.color);
  let solidBays=0,glazedBays=0;
  for(const wall of layout.shell.walls){
    let {start,end}=wall;
    // The entrance portal has its own columns, canopy, crest and sliding doors.
    if(wall.axis==='x'&&wall.line===layout.entrance.z){
      if(end<=-2.15)end=Math.min(end,-4.85);else start=Math.max(start,4.85);
    }
    const length=end-start;if(length<.12)continue;
    const middle=(start+end)/2,angle=wall.axis==='x'?0:Math.PI/2;
    const glazed=glassSides.get(wall.shopId);
    if(glazed?.shop.corner?.walls.some(w=>w.glass&&w.axis===wall.axis&&Math.abs(w.line-wall.line)<.02&&middle>=w.start&&middle<=w.end)){glazedBays+=Math.max(1,Math.ceil(length/2.4));continue;}
    if(glazed?.sides.length){
      const local=toLocal(glazed.shop,wall.axis==='x'?middle:wall.line,wall.axis==='x'?wall.line:middle);
      if(glazed.sides.some(side=>Math.abs(local.x-side*3.18)<.02)){
        // The shop supplies its clear, framed side wall; do not clad over it.
        glazedBays+=Math.max(1,Math.ceil(length/2.4));continue;
      }
    }
    const projection=Math.min(1,facadeClearance(layout,wall)/.58);
    function piece(along,y,out,w,h,d,color){
      if(projection<.001)return;
      out*=projection;d*=projection;
      const x=(wall.axis==='x'?along:wall.line)-wall.nx*out;
      const z=(wall.axis==='x'?wall.line:along)-wall.nz*out;
      box(x,y,z,w,h,d,color,angle);
    }

    // The stone base and panel joints sit beneath the continuous cornice.
    piece(middle,.43,.2,length+.08,.78,.28,'#58615d');
    piece(middle,.86,.27,length+.1,.065,.16,bronze);

    if(wall.shopId){
      // Large stone cassettes with recessed joints, above a durable dark base.
      piece(middle,2.73,.19,length,3.7,.16,joint);
      const count=Math.max(1,Math.ceil(length/1.65)),bay=length/count;
      for(let i=0;i<count;i++){
        const along=start+(i+.5)*bay,w=Math.max(.08,bay-.045);
        for(let row=0;row<2;row++)piece(along,1.56+row*1.36,.29,w,1.31,.105,stone[(i+row)%stone.length]);
        // Back-painted glass spandrels keep the product walls intact inside.
        piece(along,4.105,.305,w,.94,.06,'#476276');
        piece(along,4.48,.343,w-.025,.035,.012,'#8a9b9e');
        piece(along,3.72,.343,w-.025,.025,.012,'#617c8a');
        solidBays++;
      }
      piece(middle,3.61,.35,length,.065,.1,bronze);
      // Recessed ribs and warm up/down sconces break up the solid elevations.
      const lights=Math.max(1,Math.floor(length/4.5));
      for(let i=0;i<lights;i++){
        const along=start+(i+.5)*length/lights;
        if(length<1.6)continue;
        piece(along,2.35,.355,.17,2.62,.08,metal);
        piece(along,2.3,.44,.2,.62,.18,joint);
        piece(along,2.02,.54,.15,.06,.035,'#ffe4ab');
        piece(along,2.58,.54,.15,.06,.035,'#ffe4ab');
      }
    }else{
      // Retain the clear curtain wall, adding an outward-facing frame system.
      const count=Math.max(1,Math.ceil(length/3)),bay=length/count;
      for(let i=0;i<=count;i++){
        const along=start+i*bay;
        piece(along,2.7,.2,.15,3.63,.18,metal);
        piece(along,2.7,.3,.035,3.58,.025,bronze);
      }
      piece(middle,1.04,.23,length,.065,.14,metal);
      piece(middle,3.98,.23,length,.065,.14,metal);
      glazedBays+=count;
    }
    // The same deep corner trim finishes solid walls and glass corridors.
    for(const along of[start,end]){
      piece(along,2.72,.27,.15,3.64,.18,metal);
      piece(along,2.72,.375,.035,3.58,.035,bronze);
    }
  }
  return{solidBays,glazedBays};
}
