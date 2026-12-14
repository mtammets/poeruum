export const TOTEM_SECONDS=15;
// These are scene units, not metres: the existing people are 2.6–2.9 units
// tall. Double both screen dimensions for four times the original area.
export const TOTEM_SCALE=2;
export const TOTEM_BASE_SIZE={width:.72,height:1.85,depth:.19,baseWidth:.84,baseDepth:.44,screenWidth:.61,screenHeight:1.25,screenY:1.09};
export const TOTEM_SIZE=Object.fromEntries(Object.entries(TOTEM_BASE_SIZE).map(([key,value])=>[key,value*TOTEM_SCALE]));

export function totemPlacements(entrance){
  return[
    {id:'entrance-west',x:-5.3,z:entrance.z+2.2,angle:0,zone:null,outside:true},
    {id:'entrance-east',x:5.3,z:entrance.z+2.2,angle:0,zone:null,outside:true},
    // Align the shop-side edge with the former counter post. Half the screen
    // fronts the corridor opening; the base stays on the wider atrium side.
    {id:'west',x:-11.75,z:2.1,angle:Math.PI/2,zone:'west'},
    {id:'east',x:11.75,z:-2.1,angle:-Math.PI/2,zone:'east'},
  ];
}
export function touchesTotem(totem,x,z,radius=0){
  const dx=x-totem.x,dz=z-totem.z,c=Math.cos(totem.angle),s=Math.sin(totem.angle);
  return Math.abs(c*dx-s*dz)<TOTEM_SIZE.baseWidth/2+radius&&Math.abs(s*dx+c*dz)<TOTEM_SIZE.baseDepth/2+radius;
}

// Every screen shares this selection. Rotate shops first so a large catalogue
// cannot crowd out small shops, then advance each shop's product on its next turn.
export function totemCard(shops,round=0){
  const publicShops=shops.filter(s=>s.status==='open'&&s.products?.some(p=>p.image));
  if(!publicShops.length)return null;
  const shop=publicShops[round%publicShops.length],products=shop.products.filter(p=>p.image);
  const product=products[Math.floor(round/publicShops.length)%products.length];
  return{shop,product,key:shop.id+':'+product.id};
}

// Centre-crop the photo to cover the portrait screen without stretching it.
export function totemCrop(width,height){
  const aspect=TOTEM_SIZE.screenWidth/TOTEM_SIZE.screenHeight,w=Math.min(width,height*aspect),h=w/aspect;
  return{x:(width-w)/2,y:(height-h)/2,width:w,height:h};
}
