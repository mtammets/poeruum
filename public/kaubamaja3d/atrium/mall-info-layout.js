export const isArgentum=shop=>shop.id==='181cd1c7-b31e-4371-a96c-1d9cc157faf3'||shop.slug==='argentum-estonicum';
export function configureArgentum(shop){if(isArgentum(shop))Object.assign(shop,{x:-21.6,z:-5,angle:0,wing:'west'});}

// Rendering and navigation share the same curved front. The shorter right
// return leaves a staff entrance, closed by a waist-high timber gate.
function frontArc(counter,rx,rz){
  return Array.from({length:49},(_,i)=>{const a=-Math.PI/2+i*Math.PI/48;return{x:counter.x+Math.sin(a)*rx,z:counter.z+Math.cos(a)*rz};});
}
export function infoCounterOutline(counter,inset=0){
  const outer=frontArc(counter,counter.rx-inset,counter.rz-inset);
  const inner=frontArc(counter,counter.rx-counter.thickness+inset,counter.rz-counter.thickness+inset).reverse();
  return[{x:outer[0].x,z:counter.back+inset},...outer,{x:outer.at(-1).x,z:counter.returnEnd+inset},
    {x:inner[0].x,z:counter.returnEnd+inset},...inner,{x:inner.at(-1).x,z:counter.back+inset}];
}
export function makeInfoDesk(shops){
  if(!shops.some(isArgentum))return null;
  const counter={x:6,z:-12.25,rx:3,rz:1.4,thickness:.66,back:-15.08,returnEnd:-13.55,top:1.7,
    x0:3,x1:9,z0:-15.08,z1:-10.85};
  const staffArea=[{x:counter.x0,z:counter.back},...frontArc(counter,counter.rx,counter.rz),{x:counter.x1,z:counter.back}];
  return{id:'info-desk',x:6,z:-11.4,bounds:{x0:1.05,x1:12.85,z0:-15.3,z1:-9.2},
    floor:{x:6.95,z:-12.25,w:11.8,d:6.1,kind:'info'},
    approach:{x:-21.1,z:-1.575,w:8.2,d:7.25,kind:'foyer'},
    counter,staffArea,
    places:[4.7,7.3].map((x,i)=>({id:'info-place-'+i,x,z:-10.15,angle:Math.PI})),
    queue:[-8.3,-6.8,-5.3,-3.8].map((z,i)=>({id:'info-queue-'+i,x:3.5,z,angle:Math.PI})),
    attendant:{id:'info-attendant',outfit:'suit',x:6,z:-13.05,angle:0,scale:1.455,radius:.56,seed:174,walked:0,moving:false,phase:'in_store'}};
}
export function blocksInfoDesk(info,x,z,radius=0){
  if(!info)return false;
  const r=info.counter,clearance=radius+.035;
  if(x<r.x0-clearance||x>r.x1+clearance||z<r.z0-clearance||z>r.z1+clearance)return false;
  // The enclosure is convex. Test its interior and the distance to each edge,
  // including the curved front, so people cannot cut through a return or gate.
  let positive=false,negative=false;
  for(let i=0;i<info.staffArea.length;i++){
    const a=info.staffArea[i],b=info.staffArea[(i+1)%info.staffArea.length],dx=b.x-a.x,dz=b.z-a.z;
    const cross=dx*(z-a.z)-dz*(x-a.x);positive||=cross>0;negative||=cross<0;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
    if((x-a.x-t*dx)**2+(z-a.z-t*dz)**2<clearance*clearance)return true;
  }
  return !(positive&&negative);
}
