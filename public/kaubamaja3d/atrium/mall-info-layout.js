export const isArgentum=shop=>shop.id==='181cd1c7-b31e-4371-a96c-1d9cc157faf3'||shop.slug==='argentum-estonicum';
export function configureArgentum(shop){if(isArgentum(shop))Object.assign(shop,{x:-21.6,z:-5,angle:0,wing:'west'});}
export function makeInfoDesk(shops){
  if(!shops.some(isArgentum))return null;
  return{id:'info-desk',x:6,z:-11.4,bounds:{x0:1.05,x1:12.85,z0:-15.3,z1:-9.2},
    floor:{x:6.95,z:-12.25,w:11.8,d:6.1,kind:'info'},
    approach:{x:-21.1,z:-1.575,w:8.2,d:7.25,kind:'foyer'},
    counter:{x0:3.55,x1:8.45,z0:-11.95,z1:-10.85},
    places:[4.7,7.3].map((x,i)=>({id:'info-place-'+i,x,z:-10.15,angle:Math.PI})),
    queue:[-8.3,-6.8,-5.3,-3.8].map((z,i)=>({id:'info-queue-'+i,x:3.5,z,angle:Math.PI})),
    attendant:{id:'info-attendant',x:6,z:-13.05,angle:0,scale:1.455,radius:.56,seed:174,walked:0,moving:false,phase:'in_store'}};
}
export function blocksInfoDesk(info,x,z,radius){
  if(!info)return false;const r=info.counter;
  return x>r.x0-radius&&x<r.x1+radius&&z>r.z0-radius&&z<r.z1+radius||Math.hypot(x-info.attendant.x,z-info.attendant.z)<radius+info.attendant.radius;
}
