// Shop names, fascia geometry and glazing share the same architectural datum.
export const SHOP_SIGN=Object.freeze({top:5.32,height:1,bottom:4.32,center:4.82,padding:.36,textHeight:.72});
export const SHOP_GLASS_TOP=SHOP_SIGN.bottom-.06;
export const SHOP_FRONT_RISE=SHOP_GLASS_TOP-3.9;
export const SHOP_JAMB_WIDTH=.105;
// Clear width is measured between the fixed display-window frames. Closed
// construction bays retain their narrower, guarded working access.
export const shopEntranceWidth=shop=>shop.status==='open'?3.4:2.44;

export function buildShopFront(shop,{box,round,glassPanel}){
  buildShopFascia({width:shop.width},{box,round});
  const half=shopEntranceWidth(shop)/2,outer=2.72,glassStart=half+SHOP_JAMB_WIDTH;
  const paneWidth=outer-glassStart,paneCenter=(outer+glassStart)/2;
  for(const side of[-1,1]){
    round(side*3,1.97+SHOP_FRONT_RISE/2,0,.56,3.94+SHOP_FRONT_RISE,.5,'ink',.04);
    for(let k=0;k<3;k++)box(side*3-.14+k*.14,1.96+SHOP_FRONT_RISE/2,.27,.025,3.75+SHOP_FRONT_RISE,.035,'brass');
    const jamb=side*(half+SHOP_JAMB_WIDTH/2),center=side*(outer+half)/2,span=outer-half;
    box(jamb,(.14+SHOP_GLASS_TOP)/2,.16,SHOP_JAMB_WIDTH,SHOP_GLASS_TOP-.14,.16,'ink');
    box(center,.205,.16,span,.13,.2,'ink');
    box(center,SHOP_GLASS_TOP-.0275,.16,span,.055,.19,'ink');
    for(const face of[-1,1]){
      box(jamb,(.27+SHOP_GLASS_TOP)/2,.16+face*.09,.035,SHOP_GLASS_TOP-.27,.025,'brass');
      box(center,.255,.16+face*.11,span,.025,.025,'brass');
    }
    if(shop.status==='open')glassPanel(side*paneCenter,(.27+SHOP_GLASS_TOP)/2,.16,paneWidth,SHOP_GLASS_TOP-.27);
  }
}

export function buildShopFloorJoin(shop,{box,material}){
  // Ease the existing shop-floor finish down to the mall paving. The opening
  // has no mat, raised door sill or floor track.
  const inside=.14,outside=.055,run=.65,thickness=.016,pitch=Math.atan2(inside-outside,run);
  box(0,(inside+outside)/2-thickness*Math.cos(pitch)/2,run/2-thickness*Math.sin(pitch)/2,
    shopEntranceWidth(shop),thickness,Math.hypot(run,inside-outside),material,0,pitch);
}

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
