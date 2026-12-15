// Shop names, fascia geometry and glazing share the same architectural datum.
export const SHOP_SIGN=Object.freeze({top:5.32,height:1,bottom:4.32,center:4.82,padding:.36,textHeight:.72});
export const SHOP_GLASS_TOP=SHOP_SIGN.bottom-.06;
export const SHOP_FRONT_RISE=SHOP_GLASS_TOP-3.9;

export function shopSignFaces(shop){
  if(!shop.corner)return[{x:shop.x,z:shop.z,angle:shop.angle,width:shop.width||6.6}];
  // Join glazing on either side of a doorway into its actual continuous fascia.
  // The door is not necessarily at the centre of that fascia.
  const faces=new Map();
  for(const wall of shop.corner.walls){
    if(!wall.glass||wall.fullHeight)continue;
    const key=wall.axis+':'+wall.line,face=faces.get(key);
    if(face){face.start=Math.min(face.start,wall.start);face.end=Math.max(face.end,wall.end);}
    else faces.set(key,{...wall});
  }
  return[...faces.values()].map(w=>({x:w.axis==='x'?(w.start+w.end)/2:w.line,
    z:w.axis==='x'?w.line:(w.start+w.end)/2,angle:Math.atan2(w.normal[0],w.normal[1]),width:w.end-w.start}));
}

export function buildShopFascia(face,{box,round}){
  const {x=0,z=0,width=6.6,angle=0}=face;
  const at=d=>[x+Math.sin(angle)*d,z+Math.cos(angle)*d];
  let [px,pz]=at(.06);round(px,SHOP_SIGN.center,pz,width,SHOP_SIGN.height,.56,'ink',.045,angle);
  [px,pz]=at(.29);box(px,SHOP_SIGN.bottom-.04,pz,width-.24,.055,.05,'cream',angle);
  [px,pz]=at(.04);box(px,5.35,pz,width+.05,.055,.65,'ink',angle);
  [px,pz]=at(.35);box(px,5.385,pz,width+.05,.025,.035,'brass',angle);
}
