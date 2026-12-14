// Presence, setup progress and product names do not change the building.
// Rebuilding for those updates paused the whole animation on every edit.
export function sceneSignature(stores){
  return JSON.stringify(stores.map(s=>({id:s.id,slug:s.slug,status:s.status,
    name:s.status==='open'?s.name:null,logo:s.status==='open'?s.logo:null,
    product_count:Math.max(s.product_count||0,s.products?.length||0),
    products:s.status==='open'?(s.products||[]).map(p=>({id:p.id,image:p.image})):[]})));
}

export function refreshCatalogMetadata(layout,stores){
  const fresh=new Map(stores.map(s=>[s.id,s]));
  for(const shop of layout.shops){
    const next=fresh.get(shop.id);if(!next)continue;
    shop.building_active=next.building_active;shop.step=next.step;shop.name=next.name;
    const products=new Map((next.products||[]).map(p=>[p.id,p]));
    for(const frame of shop.gallery){const product=products.get(frame.product.id);if(product)frame.product.name=product.name;}
  }
}
