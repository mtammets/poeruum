export const parkRandom=(i,s=0)=>{let n=Math.imul(i+1,374761393)^Math.imul(s+7,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296;};

// One sampled centreline drives paving, edging, planting clearances and lamps.
// Joining paths use their actual endpoints, so they cannot stop short of a walk.
export function parkPath(id,knots,width,closed=false){
  const points=[],count=closed?knots.length:knots.length-1;
  const at=i=>knots[closed?(i+knots.length)%knots.length:Math.max(0,Math.min(knots.length-1,i))];
  for(let i=0;i<count;i++)for(let j=0;j<12;j++){
    const t=j/12,t2=t*t,t3=t2*t,p=[at(i-1),at(i),at(i+1),at(i+2)];
    const axis=k=>.5*((2*p[1][k])+(-p[0][k]+p[2][k])*t+(2*p[0][k]-5*p[1][k]+4*p[2][k]-p[3][k])*t2+(-p[0][k]+3*p[1][k]-3*p[2][k]+p[3][k])*t3);
    points.push({x:axis(0),z:axis(1)});
  }
  points.push(closed?{...points[0]}:{x:knots.at(-1)[0],z:knots.at(-1)[1]});
  let length=0;points.forEach((p,i)=>{if(i)length+=Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z);p.distance=length;});
  return{id,width,closed,points,length};
}
export function distanceToParkPath(path,x,z){
  let nearest=Infinity;
  for(let i=1;i<path.points.length;i++){
    const a=path.points[i-1],b=path.points[i],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
    nearest=Math.min(nearest,Math.hypot(x-a.x-t*dx,z-a.z-t*dz));
  }
  return nearest;
}
export function parkBedPoint(bed,angle,scale=1){
  const x=Math.cos(angle)*bed.rx*scale,z=Math.sin(angle)*bed.rz*scale,c=Math.cos(bed.angle||0),s=Math.sin(bed.angle||0);
  return{x:bed.x+c*x+s*z,z:bed.z-s*x+c*z};
}
const inRectangle=(r,x,z,pad=0)=>x>=r.x0-pad&&x<=r.x1+pad&&z>=r.z0-pad&&z<=r.z1+pad;
export function makeWinterPark(layout,paved=[]){
  const footprint=[...layout.shell.rectangles,...layout.upper.shell.rectangles];
  const west=Math.min(-32,...footprint.map(r=>r.x0)),east=Math.max(32,...footprint.map(r=>r.x1)),back=Math.min(...footprint.map(r=>r.z0));
  const loop=parkPath('garden-loop',[[0,38],[-20,35],[west-7,24],[west-10,-2],[west-7,back*.55],[west*.55,back-7],[0,back-10],[east*.55,back-7],[east+7,back*.55],[east+10,-2],[east+7,24],[20,35]],3,true);
  const paths=[loop,parkPath('arrival-walk',[[0,24],[0,44],[0,74],[0,108]],6.4),
    parkPath('west-link',[[west-1,-2],[west-10,-2]],2.8),parkPath('east-link',[[east+1,-2],[east+10,-2]],2.8),
    parkPath('rear-link',[[0,back-1],[0,back-10]],2.8),
    parkPath('west-arrival-link',[[west+1,14],[west-3,18],[west-7,24]],2.8),parkPath('east-arrival-link',[[east-1,14],[east+3,18],[east+7,24]],2.8),
    parkPath('cafe-garden',[[west+13,-12.5],[west+9,-17],[west+2,-19],[west-7,back*.55]],2.6)];
  const beds=[
    {id:'arrival-west',x:-9,z:29,rx:4.2,rz:2.1,angle:0,kind:'heath',seat:true},
    {id:'arrival-east',x:9,z:29,rx:4.2,rz:2.1,angle:0,kind:'heath',seat:true},
    {id:'west-forecourt',x:-26,z:24,rx:7,rz:4.3,angle:.16,kind:'birch',seat:true},
    {id:'east-forecourt',x:26,z:25,rx:6.5,rz:4,angle:-.22,kind:'spruce',seat:true},
    {id:'cafe-grove',x:west+9,z:back*.68,rx:6.2,rz:3.6,angle:-.3,kind:'birch',seat:false},
    {id:'east-garden',x:east-10,z:back*.64,rx:5.7,rz:4.2,angle:.4,kind:'spruce',seat:false},
    {id:'northwest-garden',x:-20,z:back+3.5,rx:4.9,rz:3.3,angle:.45,kind:'birch',seat:false},
    {id:'northeast-garden',x:20,z:back+3.5,rx:5.4,rz:3.8,angle:-.35,kind:'spruce',seat:false},
  ].filter(b=>!footprint.some(r=>inRectangle(r,b.x,b.z,Math.min(b.rx,b.rz)+.8)));
  const clear=(x,z,r=.3,bed=false)=>!footprint.some(b=>inRectangle(b,x,z,r+1))&&(bed||!paved.some(b=>inRectangle(b,x,z,r+.3)))&&!paths.some(p=>distanceToParkPath(p,x,z)<p.width/2+r+.4);
  const trees=[],shrubs=[],grasses=[];
  for(const [bi,bed]of beds.entries()){
    if(bed.kind!=='heath')for(let j=0;j<3;j++){
      const p=parkBedPoint(bed,1.3+j*2.15,.42),height=bed.kind==='birch'?5.4+parkRandom(j,bi)*2:3.8+parkRandom(j,bi+8)*2.8;
      if(clear(p.x,p.z,height*.2,true))trees.push({...p,height,radius:height*.2,kind:bed.kind,seed:parkRandom(j,bi+20),bed:bed.id});
    }
    for(let j=0,count=Math.max(28,Math.round(bed.rx*bed.rz*2.2));j<count;j++){
      const p=parkBedPoint(bed,j*2.399,.2+Math.sqrt(parkRandom(j,bi+41))*.65);
      if(!clear(p.x,p.z,.2,true))continue;
      if(j%9===0)shrubs.push({...p,size:.55+parkRandom(j,bi+53)*.5,seed:parkRandom(j,bi+54)});
      else grasses.push({...p,height:.38+parkRandom(j,bi+59)*.52,seed:parkRandom(j,bi+60)});
    }
  }
  // Unequal groves bridge the formal gardens and the distant forest. Clear
  // gaps preserve the entrance axis and every existing facade camera.
  const groveCenters=[[west-16,9],[west-15,back*.65],[-25,back-15],[east+15,13],[east+16,back*.65],[24,back-16]];
  for(const [gi,[gx,gz]]of groveCenters.entries())for(let j=0;j<7;j++){
    const a=j*2.399,r=Math.sqrt(parkRandom(j,gi+70))*5.2,x=gx+Math.cos(a)*r,z=gz+Math.sin(a)*r;
    if(clear(x,z,1.5))trees.push({x,z,height:4.2+parkRandom(j,gi+80)*4.7,kind:j%4===0?'birch':'spruce',seed:parkRandom(j,gi+90),grove:gi});
  }
  const lamps=[];
  let next=5;
  for(let i=1;i<loop.points.length-1;i++){
    const p=loop.points[i];if(p.distance<next)continue;next=p.distance+11.5;
    const a=loop.points[i-1],b=loop.points[i+1],length=Math.hypot(b.x-a.x,b.z-a.z),nx=-(b.z-a.z)/length,nz=(b.x-a.x)/length;
    // Place fixtures beside the walk, keeping its full width clear.
    lamps.push({x:p.x+nx*2.05,z:p.z+nz*2.05,height:.78,angle:Math.atan2(nx,nz)});
  }
  for(const side of[-1,1])for(const z of[32.5,41,50,62,76])lamps.push({x:side*3.65,z,height:.78,angle:side*Math.PI/2});
  const clearLamps=lamps.filter(l=>!paths.some(p=>distanceToParkPath(p,l.x,l.z)<p.width/2+.24));
  return{paths,beds,trees,shrubs,grasses,lamps:clearLamps,groveCenters,
    bounds:{x0:west-24,x1:east+24,z0:back-24,z1:52},
    seatingAreas:beds.filter(b=>b.seat).length,style:'nordic-winter-park'};
}
