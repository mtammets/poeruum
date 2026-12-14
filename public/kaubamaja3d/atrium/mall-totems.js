import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js';
import {TOTEM_SIZE as size,TOTEM_BASE_SIZE as base,TOTEM_SCALE,TOTEM_SECONDS,totemCard,totemCrop} from './totem-data.js';

export function buildTotemFrames(layout,{round}){
  for(const t of layout.totems){
    const part=(x,y,z,w,h,d,color,r=.025)=>round(t.x+(Math.cos(t.angle)*x+Math.sin(t.angle)*z)*TOTEM_SCALE,y*TOTEM_SCALE,t.z+(-Math.sin(t.angle)*x+Math.cos(t.angle)*z)*TOTEM_SCALE,w*TOTEM_SCALE,h*TOTEM_SCALE,d*TOTEM_SCALE,color,r*TOTEM_SCALE,t.angle);
    part(0,.045,0,base.baseWidth,.09,base.baseDepth,'ink');
    part(0,.095,0,base.baseWidth-.045,.025,base.baseDepth-.045,'brass',.012);
    part(0,.97,0,base.width,1.76,base.depth,'ink',.055);
    for(const side of[-1,1]){
      part(0,.97,side*.098,base.width-.035,1.71,.025,'brass',.04);
      part(0,.97,side*.113,base.width-.065,1.68,.016,'ink',.035);
      part(0,base.screenY,side*.125,base.screenWidth+.025,base.screenHeight+.025,.018,'dark',.025);
      part(0,.25,side*.125,.22,.012,.014,'brass',.005);
    }
  }
}

export async function createTotemScreens(stage,layout,media){
  // Reuse the images already loaded for public shop galleries. Failed images
  // are excluded; construction shops never enter the screen catalogue.
  const shops=layout.shops.filter(s=>s.status==='open').map(shop=>({...shop,products:shop.products.map((p,i)=>({...p,picture:media.get(shop.id)?.products[i]})).filter(p=>p.image&&p.picture)}));
  const width=512,height=Math.round(width*size.screenHeight/size.screenWidth),thumbnails=new Map();
  // Resize catalogue originals once, before revealing the new scene. Canvas
  // redraws during playback then copy small bitmaps instead of resampling
  // multi-megapixel photographs on the Pi's animation thread.
  await Promise.all([...new Set(shops.flatMap(s=>s.products.map(p=>p.picture)))].map(async img=>{
    const crop=totemCrop(img.width,img.height);
    try{thumbnails.set(img,await createImageBitmap(img,crop.x,crop.y,crop.width,crop.height,{resizeWidth:width,resizeHeight:height,resizeQuality:'high'}));}catch{thumbnails.set(img,img);}
  }));
  for(const shop of shops)for(const product of shop.products)product.picture=thumbnails.get(product.picture);
  // Only the resized display images are needed during playback. Keeping the
  // originals as Map keys retained every decoded catalogue photograph.
  const displayImages=[...new Set(thumbnails.values())];thumbnails.clear();
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;texture.magFilter=T.LinearFilter;
  let currentRound=0,transitions=0,disposed=false;
  const parts=[];
  for(const t of layout.totems)for(const back of[false,true]){
    const angle=t.angle+(back?Math.PI:0),g=new T.PlaneGeometry(size.screenWidth,size.screenHeight);
    g.rotateY(angle);g.translate(t.x+Math.sin(angle)*.137*TOTEM_SCALE,size.screenY,t.z+Math.cos(angle)*.137*TOTEM_SCALE);parts.push(g);
  }
  const geometry=mergeGeometries(parts,false);parts.forEach(p=>p.dispose());
  // Keep the screen in front of its cached backing when the camera crop moves.
  // The slope bias compensates for sampling depth from the static image.
  const material=new T.MeshBasicMaterial({map:texture,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const mesh=new T.Mesh(geometry,material);mesh.name='LED totem screens';mesh.frustumCulled=false;stage.life.add(mesh);
  function draw(round){
    const card=totemCard(shops,round);ctx.fillStyle='#10241e';ctx.fillRect(0,0,width,height);
    if(card){
      const img=card.product.picture,crop=totemCrop(img.width,img.height);
      ctx.drawImage(img,crop.x,crop.y,crop.width,crop.height,0,0,width,height);
    }
    texture.needsUpdate=true;return card;
  }
  let card=draw(0);
  // All eight faces sample the same full image. One texture upload changes
  // every screen on the same frame, with no fade or blank frame between photos.
  function update(seconds=0){
    if(disposed)return;
    const round=Math.max(0,Math.floor(seconds/TOTEM_SECONDS));
    if(round!==currentRound){card=draw(round);currentRound=round;transitions++;}
  }
  return{update,get state(){return{count:layout.totems.length,faces:layout.totems.length*2,drawCalls:1,scale:TOTEM_SCALE,height:size.height,screenArea:size.screenWidth*size.screenHeight,round:currentRound,transitions,transitioning:false,texture:[width,height],screens:layout.totems.map(t=>({id:t.id,x:t.x,z:t.z,angle:t.angle,outside:!!t.outside,storeId:card?.shop.id||null,productId:card?.product.id||null}))};},
    dispose(){disposed=true;stage.life.remove(mesh);geometry.dispose();material.dispose();texture.dispose();for(const image of displayImages)image.close?.();displayImages.length=0;}};
}
