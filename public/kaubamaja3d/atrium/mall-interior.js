import {createLiftLed} from './mall-lift-led.js';
import {createCeiling} from './mall-ceiling.js';
import {createRoofLed} from './mall-roof-led.js';
import {createFacadeScreen} from './mall-facade-screen.js';
import {createInteriorPanorama} from './mall-interior-panorama.js';
import {glassMaterial} from './mall-glass.js';
import {prepareUpperNavigationAsync} from './mall-upper-layout.js';
import * as T from '../vendor/three.module.min.js';
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js';
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js';
import {ENTRANCE_Z} from './mall-layout.js';
import {createHoliday,createHolidayGlow} from './mall-holiday.js';
import {buildExterior,eveningMaterial} from './mall-exterior.js';
import {buildFacade,corridorGlassSides} from './mall-facade.js';
import {buildCommonFloor,buildStoneFloor} from './mall-floor.js';
import {buildShopSign} from './mall-signs.js';
import {buildShopFront,buildShopFloorJoin,shopSignFaces} from './mall-shopfront.js';
import {buildTotemFrames,createTotemScreens} from './mall-totems.js';
import {buildLiftShaft,createLiftMotion} from './mall-lift.js';
import {buildCafe,createCafeMotion} from './mall-cafe.js';
import {createCafeCups} from './mall-cafe-reading.js';
import {buildShopCeilings,buildUpperGallery,buildMallRoof} from './mall-upper-architecture.js';
import {buildUpperLevel} from './mall-upper-level.js';
import {buildNordicLandscape} from './mall-landscape.js';
import {createSnowfall} from './mall-weather.js';
import {buildCornerShop} from './mall-corner.js';
import {buildInfoDesk} from './mall-info-interior.js';
import {createInfoMotion} from './mall-info-motion.js';
import {shopMaterials} from './mall-shop-materials.js';
import {buildFinishedWall,buildProductFrame,finishShopColumn} from './mall-shop-fitout.js';
import {createProductLabels} from './mall-product-labels.js';
import {buildWallBranding} from './mall-wall-branding.js';
import {loadMallImage,yieldToBrowser} from './mall-media.js';
import {createProductMedia} from './mall-product-media.js';

const materials=new Map(),assets=new Map();
const palette={stone:'#414e45',joint:'#344037',ivory:'#cfc5ac',cream:'#f4d8a1',ink:'#19352e',steel:'#596b62',brass:'#b5965d',wood:'#795938',walnut:'#483321',green:'#355b43',leaf:'#69885c',dark:'#10231e'};
function material(c,exterior=false,warm=false){if(c?.isMaterial)return c;c=palette[c]||c;const key=(exterior?(warm?'exterior-warm:':'exterior:'):'')+c;if(!materials.has(key)){
  const glow=c==='#f4d8a1'||c==='#ffe4ab';
  const glazed=c==='#476276';
  const mat=c==='glass'?new T.MeshBasicMaterial({color:'#b8d2c4',opacity:.1,transparent:true,side:T.DoubleSide,depthWrite:false}):new T.MeshStandardMaterial({color:c,roughness:glazed?.18:.65,metalness:glazed?.48:c===palette.brass||c==='#c8a05b'?.45:.03,envMapIntensity:glazed?.65:.35,emissive:glow?c:'#000000',emissiveIntensity:c==='#ffe4ab'?1.5:glow?.4:0});
  materials.set(key,exterior?eveningMaterial(mat,warm):mat);
}return materials.get(key);}
function image(url,product=false){if(!url)return Promise.resolve(null);const key=(product?'product:':'')+url;if(!assets.has(key))assets.set(key,loadMallImage(url,{product}));return assets.get(key);}
function texture(draw,w=1024,h=256){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}
function contain(ctx,img,x,y,w,h){const s=Math.min(w/img.width,h/img.height);ctx.drawImage(img,x+(w-img.width*s)/2,y+(h-img.height*s)/2,img.width*s,img.height*s);}

export async function buildInterior(stage,layout,ledRest){
  // Give each shop a turn before downloading the next photograph from a large
  // gallery. The architecture never waits for a product image or its timeout.
  const galleries=layout.shops.filter(s=>s.status==='open').map(s=>s.gallery||[]),frames=[];
  for(let i=0;galleries.some(g=>i<g.length);i++)for(const g of galleries)if(g[i])frames.push(g[i]);
  const media=createProductMedia(frames,{bufferLimit:stage.quality?.photoBuffer});let productsActive=false,lastProducts=-Infinity;
  const brand=await image('/kaubamaja3d/branding/poeruum.svg');await prepareUpperNavigationAsync(layout.upper);stage.clearArchitecture();
  const root=stage.staticRoot,batches=new Map(),geometries=new Map(),glazing=[],obj=new T.Object3D(),scope=new T.Matrix4();
  const shopFinishes=layout.shops.some(s=>s.status==='open')?shopMaterials(texture):null;
  let owner=null,tag=null,normal=null,shopScope=null;
  const cube=new T.BoxGeometry(1,1,1),sphere=new T.SphereGeometry(1,14,10),cylinder=new T.CylinderGeometry(1,1,1,32),pane=new T.PlaneGeometry(1,1);
  function metadata(){const n=normal&&{x:Math.cos(shopScope?.angle||0)*normal[0]+Math.sin(shopScope?.angle||0)*normal[1],z:-Math.sin(shopScope?.angle||0)*normal[0]+Math.cos(shopScope?.angle||0)*normal[1]};return{shopId:owner,kind:tag,wallNormal:n};}
  function add(g,c,x,y,z,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){
    obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz);obj.scale.set(sx,sy,sz);obj.updateMatrix();
    let part=g.clone().applyMatrix4(obj.matrix).applyMatrix4(scope);if(part.index){const p=part.toNonIndexed();part.dispose();part=p;}
    const mat=material(c,tag==='exterior'||tag==='exterior-trim',tag==='exterior-trim'),meta=metadata(),key=mat.uuid+JSON.stringify(meta);
    if(mat.userData.worldScale){
      const positions=part.attributes.position,normals=part.attributes.normal,uv=new Float32Array(positions.count*2),[u,v]=mat.userData.worldScale;
      for(let i=0;i<positions.count;i++){const nx=Math.abs(normals.getX(i)),ny=Math.abs(normals.getY(i)),nz=Math.abs(normals.getZ(i));uv[i*2]=(nx>nz?positions.getZ(i):positions.getX(i))/u;uv[i*2+1]=(ny>.65?positions.getZ(i):positions.getY(i))/v;}
      part.setAttribute('uv',new T.BufferAttribute(uv,2));
    }
    if(!batches.has(key))batches.set(key,{mat,meta,parts:[]});batches.get(key).parts.push(part);stage.addVisibilityGeometry?.(part,mat,meta);
  }
  const box=(x,y,z,w,h,d,c,ry=0,rx=0)=>add(cube,c,x,y,z,w,h,d,rx,ry);
  const round=(x,y,z,w,h,d,c,r=.08,ry=0)=>{const key=[w,h,d,r].join(':');if(!geometries.has(key))geometries.set(key,new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/3,h/3,d/3)));add(geometries.get(key),c,x,y,z,1,1,1,0,ry);};
  const ball=(x,y,z,r,c,sx=1,sy=1,sz=1)=>add(sphere,c,x,y,z,r*sx,r*sy,r*sz);
  const cyl=(x,y,z,r,h,c,sx=1,sz=1)=>add(cylinder,c,x,y,z,r*sx,h,r*sz);
  function glassPanel(x,y,z,w,h,angle=0,kind='front',rx=0,points=null){
    if(points){glazing.push({points,shopId:owner,kind});return;}
    obj.position.set(x,y,z);obj.rotation.set(rx,angle,0);obj.scale.set(w,h,1);obj.updateMatrix();
    const matrix=new T.Matrix4().multiplyMatrices(scope,obj.matrix);let marking=null;
    if(y-h/2<1.45&&y+h/2>1.45){
      obj.position.y=1.45;obj.scale.y=.028;obj.updateMatrix();marking=new T.Matrix4().multiplyMatrices(scope,obj.matrix);
    }
    glazing.push({matrix,marking,shopId:owner,kind});
  }
  const holiday=createHoliday({add,box,cyl});
  function picture(tex,x,y,z,w,h,angle=0){
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,transparent:true,side:T.FrontSide}));
    m.position.set(x,y,z);m.rotation.y=angle;m.updateMatrix();m.applyMatrix4(scope);Object.assign(m.userData,metadata(),{ownedMaterial:true});root.add(m);return m;
  }
  const productLabels=createProductLabels({texture,picture,box,materials:shopFinishes});
  function tree(x,z,h=3.6,r=.65,planter=true){
    if(planter){cyl(x,.4,z,r,.8,'ink');cyl(x,.81,z,r+.035,.06,'brass');cyl(x,.85,z,r*.9,.02,'walnut');}
    cyl(x,h*.48,z,.075,h*.9,'walnut');
    for(let i=0;i<9;i++){const a=i*2.399,rr=.2+(i%3)*.22;ball(x+Math.sin(a)*rr,h-.5+(i%3)*.35,z+Math.cos(a)*rr,.5,i%3===0?'leaf':'green',1.1,1.25,1.05);}
  }
  tag='exterior';layout.exterior=buildExterior(root,layout,{add,box,round});
  layout.exterior.facade=buildFacade(layout,{box,band(positions,color){
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.computeVertexNormals();
    tag='exterior-trim';add(geometry,color,0,0,0);tag='exterior';geometry.dispose();
  }});tag=null;await yieldToBrowser();
  // One continuous tiled finish covers the joined atrium and corridor slabs.
  for(const f of layout.floors){
    round(f.x,-.24,f.z,f.w+.42,.48,f.d+.42,'dark',.15);
  }
  const floorMaterial=buildCommonFloor(root,layout,stage.quality?.floorSize).material;
  await yieldToBrowser();
  // Glazed infill closes the gaps between boutiques and joins the corridors.
  // Shop backs and side walls already occupy their portions of this outline.
  tag='shell';
  for(const wall of layout.shell.walls){
    if(wall.shopId)continue;
    let {start,end}=wall;
    if(wall.axis==='x'&&wall.line===ENTRANCE_Z){if(end<=-2.15)end=Math.min(end,-4.7);else start=Math.max(start,4.7);}
    const length=end-start;if(length<.01)continue;
    const x=wall.axis==='x'?(start+end)/2:wall.line,z=wall.axis==='x'?wall.line:(start+end)/2,angle=wall.axis==='x'?0:Math.PI/2;
    box(x,.48,z,length+.12,.82,.24,'ink',angle);
    box(x,4.86,z,length+.12,.64,.32,'ink',angle);
    box(x,5.2,z,length+.18,.1,.4,'brass',angle);
    box(x+wall.nx*.18,4.49,z+wall.nz*.18,length,.045,.045,'cream',angle);
    box(x+wall.nx*.14,.83,z+wall.nz*.14,length,.055,.06,'brass',angle);
    add(pane,'glass',x,2.7,z,length,3.6,1,0,angle);
    const bays=Math.max(1,Math.ceil(length/3));
    for(let i=0;i<=bays;i++){
      const p=start+length*i/bays,px=wall.axis==='x'?p:wall.line,pz=wall.axis==='x'?wall.line:p;
      box(px,2.65,pz,.18,5.15,.18,'ink');
      box(px+wall.nx*.105,2.65,pz+wall.nz*.105,.04,4.9,.04,'brass');
    }
  }
  tag='upper-frame';layout.upperLevel=buildUpperLevel(layout,{box,glassPanel});await yieldToBrowser();
  tag='shop-ceiling';layout.ceilings=buildShopCeilings(layout,{box});await yieldToBrowser();
  tag='upper-gallery';buildUpperGallery(layout,{box,round,cyl,ball,glassPanel,floor(rectangles,y){buildStoneFloor(root,rectangles,y,'upper-gallery',floorMaterial);}});await yieldToBrowser();
  tag='roof-frame';layout.roof=buildMallRoof(layout,{box,glassPanel});tag=null;await yieldToBrowser();
  // Retain arcade framing only along the remaining original shop bays.
  // The corner shop and info desk already have complete fascia and ceilings;
  // their former rear crossbars would project unsupported into the atrium.
  tag='arcade';
  for(const {side,x,z0,z1,posts} of layout.arcades){
    normal=[-side,0];
    box(x,5.02,(z0+z1)/2,.62,.18,z1-z0,'ink');
    for(const z of posts){
      round(x,2.5,z,.42,5,.42,'ink',.05);
      box(side*12.31,2.5,z,.035,4.75,.22,'brass');
    }
  }
  tag=null;normal=null;
  // A recessed green plinth supports a bevelled timber seat and raised planter.
  // Keep the seat at 52 cm so existing sitting poses still meet the wood.
  const g=layout.garden;
  cyl(g.x,.18,g.z,1,.25,'ink',g.rx-.16,g.rz-.16);
  cyl(g.x,.31,g.z,1,.035,'brass',g.rx-.12,g.rz-.12);
  cyl(g.x,.35,g.z,1,.025,'cream',g.rx-.1,g.rz-.1);
  cyl(g.x,.41,g.z,1,.12,'walnut',g.rx-.025,g.rz-.025);
  const timbers=['#9c7849','#a88454','#ac8c5c'];
  for(let i=0;i<96;i++){
    const a=i*Math.PI*2/96+.006,b=(i+1)*Math.PI*2/96-.006,shape=new T.Shape();
    shape.moveTo(Math.sin(a)*g.rx,Math.cos(a)*g.rz);shape.lineTo(Math.sin(b)*g.rx,Math.cos(b)*g.rz);
    shape.lineTo(Math.sin(b)*(g.rx-.62),Math.cos(b)*(g.rz-.62));shape.lineTo(Math.sin(a)*(g.rx-.62),Math.cos(a)*(g.rz-.62));shape.closePath();
    const slat=new T.ExtrudeGeometry(shape,{depth:.115,bevelEnabled:true,bevelSegments:1,bevelSize:.012,bevelThickness:.008,steps:1});
    add(slat,timbers[i%timbers.length],g.x,.512,g.z,1,1,1,Math.PI/2);slat.dispose();
  }
  cyl(g.x,.68,g.z,1,.34,'ink',g.rx-.65,g.rz-.65);
  cyl(g.x,.86,g.z,1,.03,'brass',g.rx-.63,g.rz-.63);
  cyl(g.x,.87,g.z,1,.025,'#283d30',g.rx-.73,g.rz-.73);
  const treeLights=holiday.tree(g.x,g.z);
  buildTotemFrames(layout,{round});
  tag='lift';buildLiftShaft(layout.lift,{box,glassPanel,picture,texture});
  tag='cafe';const cafeGlass=buildCafe(root,layout.cafe,{add,box,round,cyl,ball,picture,texture});tag=null;
  tag='info';buildInfoDesk(layout.info,layout.shell.walls,{add,box,round,cyl,picture,texture});tag=null;
  await yieldToBrowser();
  for(const x of[-8.5,8.5])tree(x,7.6,3.55,.62);
  // Tall sidelights and a glazed transom share one slender bronze frame.
  // The moving leaves slide behind the fixed glass, on a recessed track.
  tag='portal';
  for(const side of[-1,1]){
    round(side*4.25,2.55,ENTRANCE_Z,.9,5.1,.95,'ink',.1);
    for(let k=0;k<6;k++)box(side*4.25-.36+k*.145,2.65,ENTRANCE_Z+.49,.035,4.9,.05,'brass');
    for(const x of[side*2.2,side*3.81]){
      box(x,2.29,ENTRANCE_Z+.16,.1,4.42,.16,'ink');
      for(const face of[-1,1])box(x,2.29,ENTRANCE_Z+.16+face*.09,.045,4.42,.025,'brass');
    }
    box(side*3.005,.13,ENTRANCE_Z+.16,1.61,.12,.19,'ink');
    for(const face of[-1,1]){
      box(side*3.005,.17,ENTRANCE_Z+.16+face*.105,1.61,.035,.025,'brass');
    }
  }
  box(0,4.465,ENTRANCE_Z+.16,7.72,.09,.19,'ink');
  box(0,3.7,ENTRANCE_Z+.1,4.4,.16,.28,'ink');
  for(const face of[-1,1]){
    box(0,4.465,ENTRANCE_Z+.16+face*.11,7.62,.035,.025,'brass');
    box(0,3.635,ENTRANCE_Z+.1+face*.155,4.3,.025,.025,'brass');
    round(0,3.71,ENTRANCE_Z+.1+face*.165,.2,.065,.045,'dark',.012);
  }
  round(0,5.04,ENTRANCE_Z,9.7,.72,2.15,'ink',.16);
  round(0,4.65,ENTRANCE_Z,9.45,.12,2.05,'walnut',.05);
  for(let x=-4.5;x<=4.5;x+=.27)box(x,4.57,ENTRANCE_Z,.12,.08,1.96,'wood');
  box(0,4.5,ENTRANCE_Z+.96,9.1,.045,.045,'cream');box(0,5.43,ENTRANCE_Z,9.4,.06,2.02,'ink');for(const edge of[-1,1])box(0,5.465,ENTRANCE_Z+edge*.99,9.4,.025,.04,'brass');
  const mallSign=texture((ctx,w,h)=>{ctx.fillStyle='#19352e';ctx.fillRect(0,0,w,h);ctx.fillStyle='#f6deaa';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`500 ${h*.7}px Georgia,serif`;ctx.letterSpacing='12px';ctx.fillText('KAUBAMAJA',w/2,h*.54);},2048,220);
  picture(mallSign,0,5.07,ENTRANCE_Z+1.085,8.65,.77);
  // Both sides of the physical portal carry the same correctly oriented sign.
  picture(mallSign,0,5.07,ENTRANCE_Z-1.085,8.65,.77,Math.PI);
  add(cylinder,'brass',0,6.28,ENTRANCE_Z,1.01,.22,1.01,Math.PI/2);
  const crest=texture((ctx,w,h)=>{ctx.fillStyle='#e7d2a4';ctx.beginPath();ctx.arc(w/2,h/2,w*.48,0,Math.PI*2);ctx.fill();if(brand)contain(ctx,brand,w*.2,h*.17,w*.6,h*.64);},384,384);
  for(const face of[-1,1]){
    const mark=picture(crest,0,6.28,ENTRANCE_Z+face*.12,1.82,1.82,face<0?Math.PI:0);
    // Discard the transparent corners before writing the cached depth. Only
    // the round crest may hide the animated LED behind it, not its image quad.
    mark.material.alphaTest=.05;mark.name='Poeruum entrance crest';
  }
  for(const side of[-1,1])for(const face of[-1,1])holiday.wreath(side*4.25,3.35,ENTRANCE_Z+face*.55,.43,face);
  tag=null;
  round(0,.072,ENTRANCE_Z,3.9,.07,2.15,'dark');for(let x=-1.8;x<1.9;x+=.16)box(x,.112,ENTRANCE_Z,.02,.008,1.94,'steel');
  for(const shop of layout.shops){
    shopScope=shop;scope.makeRotationY(shop.angle);scope.setPosition(shop.x,0,shop.z);owner=shop.id;
    const d=shop.depth,open=shop.status==='open';
    if(shop.corner){
      buildCornerShop(shop,{box,round,cyl,glassPanel,materials:shopFinishes,surface(kind,n){tag=kind;normal=n;}});
      for(const face of shopSignFaces(shop))buildShopSign(root,shop,face);
      if(open){
        tag='column';normal=null;
        for(const p of layout.cafe.supports)if(shop.corner.rectangles.some(r=>p.x>r.x0&&p.x<r.x1&&p.z>r.z0&&p.z<r.z1))finishShopColumn(p.x-shop.x,p.z-shop.z,{box,materials:shopFinishes});
      }
    }else{
    round(0,-.12,-d/2,6.6,.42,d+.25,'dark',.06);box(0,.11,-d/2,6.36,.06,d,open?shopFinishes.floor:'wood');
    if(!open){
      for(let z=-d+.25;z<0;z+=.32)box(0,.145,z,6.2,.008,.012,'walnut');
      for(let z=-d+.5;z<0;z+=1.6)for(let x=-2.7;x<3;x+=1.8)box(x+(Math.round(z/1.6)%2)*.65,.147,z,.012,.008,.32,'walnut');
    }
    // Display walls stay solid; empty passage-facing sides are framed glass.
    normal=[0,1];tag='wall';
    if(open)buildFinishedWall({x:0,z:-d,length:6.5,normal,trimStart:.172,trimEnd:.172},{box,materials:shopFinishes});
    else{
      round(0,2.65,-d,6.5,5.15,.22,'#677565',.04);
      box(0,.37,-d+.14,6.2,.43,.06,'walnut');box(0,4.9,-d+.18,6.3,.2,.24,'walnut');box(0,4.78,-d+.28,5.9,.045,.12,'cream');
    }
    const glassSides=corridorGlassSides(layout,shop);
    for(const side of[-1,1]){
      normal=[-side,0];
      if(glassSides.includes(side)){
        box(side*3.18,.205,-d/2,.2,.13,d,'ink');
        box(side*3.18,.255,-d/2,.22,.025,d,'brass');
        box(side*3.18,4.9,-d/2,.24,.2,d,'ink');
        box(side*3.18,5.0925,-d/2,.24,.185,d,open?shopFinishes.trim:'ink');
        box(side*3.05,4.78,-d/2,.045,.045,d-.2,'cream');
        const bays=Math.max(1,Math.ceil(d/2.4)),bay=d/bays;
        for(let i=0;i<=bays;i++){
          const z=-i*bay;
          box(side*3.18,2.535,z,.12,4.53,.12,'ink');
          for(const face of[-1,1])box(side*3.18+face*.075,2.535,z,.025,4.48,.04,'brass');
          if(i<bays)glassPanel(side*3.18,2.535,-(i+.5)*bay,bay-.12,4.53,Math.PI/2,'side');
        }
      }else{
        if(open)buildFinishedWall({x:side*3.18,z:-d/2,length:d,normal,thickness:.18,
          trimStart:side<0?.25:.122,trimEnd:side<0?.122:.25,joinStart:side>0,joinEnd:side<0},{box,materials:shopFinishes});
        else{
          box(side*3.18,2.65,-d/2,.18,5.15,d,'#858168');
          box(side*3.06,.37,-d/2,.06,.43,d,'walnut');box(side*3.05,4.9,-d/2,.25,.2,d,'walnut');box(side*2.9,4.78,-d/2,.06,.045,d-.25,'cream');
        }
      }
    }
    normal=[0,1];tag='facade';
    buildShopFront(shop,{box,round,glassPanel});
    buildShopSign(root,shop);
    }
    tag='shop-floor-join';normal=null;
    buildShopFloorJoin(shop,{box,material:open?shopFinishes.floor:'wood'});
    for(let i=0;open&&i<shop.gallery.length;i++){
      const f=shop.gallery[i];
      normal=[Math.sin(f.localRotation),Math.cos(f.localRotation)];tag='wall';
      const photoWidth=stage.quality?.photoWidth??640;
      const tex=texture((ctx,w,h)=>{ctx.fillStyle='#f5f1e7';ctx.fillRect(0,0,w,h);},photoWidth,Math.round(photoWidth*f.height/f.width));
      media.bind(f,img=>{
        const canvas=tex.image,ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
        ctx.fillStyle='#f5f1e7';ctx.fillRect(0,0,w,h);
        const margin=w*Math.min(.085/f.width,.12);
        if(img)contain(ctx,img,margin,margin,w-2*margin,h-2*margin);
        else{
          ctx.fillStyle='#566055';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='500 24px Archivo,Arial';
          ctx.fillText('Pilt lisamisel',w/2,h/2,w*.8);
        }
        tex.needsUpdate=true;
      });
      buildProductFrame(f,{box,materials:shopFinishes});
      const print=picture(tex,f.localX,f.y,f.localZ,f.width,f.height,f.localRotation);
      print.name='Product photograph: '+f.product.id;print.userData.productId=f.product.id;
      productLabels.add(f);
    }
    if(open)buildWallBranding(root,shop);
    tag=null;normal=null;
    if(!open){
      // Scaffolding and materials occupy the same blocked areas as navigation.
      for(const x of[-2.8,0,2.8])box(x,2.5,-d+.45,.1,4.9,.1,'steel');
      for(const y of[1.4,3.05,4.7]){box(0,y,-d+.45,5.8,.09,.1,'steel');box(0,y+.07,-d+.65,5.8,.06,.6,'wood');}
      for(let k=0;k<3;k++)round(-2.2+(k%2)*.7,.45+Math.floor(k/2)*.65,-3.2,.61,.66,.65,'#b89563',.035);
      box(-1.85,.85,-3.2,1.5,.05,.8,'ivory');
      // The builder measures and fixes this plank on a real work surface.
      round(-.65,1.37,-3,2.2,.12,.86,'wood',.025);
      for(const x of[-1.53,.23])for(const z of[-3.3,-2.7])box(x,.75,z,.09,1.2,.09,'steel');
      round(-.65,1.46,-2.68,1.65,.06,.22,'#d7b783',.015);
      for(const x of[-.93,-.39])cyl(x,1.504,-2.67,.022,.025,'steel');
      round(.05,1.51,-3.2,.48,.18,.27,'ink',.025);
      for(const x of[2,2.55])box(x,1.55,-2.6,.07,2.8,.08,'steel');for(let y=.4;y<2.8;y+=.35)box(2.275,y,-2.6,.6,.045,.06,'steel');
      for(const side of[-1,1]){
        for(const dx of[-.62,.62]){box(side*2.15+dx,.65,.14,.055,1.2,.06,'steel');box(side*2.15+dx,.17,.14,.3,.06,.45,'steel');}
        box(side*2.15,1,.14,1.6,.26,.08,'#c7a355');for(let k=0;k<6;k++)add(cube,'ink',side*2.15-.65+k*.26,1,.19,.12,.27,.01,0,0,-.35);
      }
    }
    await yieldToBrowser();
  }
  let batchStarted=performance.now();
  for(const {mat,meta,parts} of batches.values()){
    const bounds=new T.Box3();let vertices=0;
    for(const part of parts){part.computeBoundingBox();bounds.union(part.boundingBox);vertices+=part.attributes.position.count;if(performance.now()-batchStarted>4){await yieldToBrowser();batchStarted=performance.now();}}
    // Building-wide material batches made every small preparation tile send
    // furniture from several wings to the GPU. Keep dense batches local so
    // the camera frustum can reject the pieces outside that tile.
    const groups=new Map(),local=vertices>6000&&(bounds.max.x-bounds.min.x>12||bounds.max.z-bounds.min.z>12);
    for(const part of parts){
      const b=part.boundingBox,key=local?Math.floor((b.min.x+b.max.x)/16)+':'+Math.floor((b.min.z+b.max.z)/16):'all';
      if(!groups.has(key))groups.set(key,[]);groups.get(key).push(part);
    }
    for(const group of groups.values()){
      const mesh=new T.Mesh(mergeGeometries(group,false),mat);Object.assign(mesh.userData,meta,{ownedMaterial:!!(mat.userData.cafeOwned||mat.userData.shopOwned)});
      mesh.castShadow=!mat.transparent;mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;root.add(mesh);
      if(performance.now()-batchStarted>4){await yieldToBrowser();batchStarted=performance.now();}
    }
    parts.forEach(p=>p.dispose());
    if(performance.now()-batchStarted>6){await yieldToBrowser();batchStarted=performance.now();}
  }
  for(const g of geometries.values())g.dispose();for(const g of[cube,sphere,cylinder,pane])g.dispose();holiday.dispose();
  const grounds=layout.exterior;
  const landscape=buildNordicLandscape(stage,layout),weather=createSnowfall(stage,landscape.config);stage.landscape=landscape;
  stage.setBounds(grounds.left,grounds.right,grounds.back,grounds.front);stage.invalidate({retain:true});
  const displayLevel=ledRest?.displayLevel??{value:1};
  const infoMotion=createInfoMotion(stage,layout.info),readerCups=createCafeCups(stage),doors=createEntranceAndGlazing(stage,glazing),glow=createHolidayGlow(stage,treeLights);
  const [totems,facade,panorama,roofLed]=await Promise.all([createTotemScreens(stage,layout),createFacadeScreen(stage,layout),createInteriorPanorama(stage,layout,ledRest),createRoofLed(stage,layout)]);
  const ceiling=createCeiling(stage,layout,displayLevel,ledRest?.showClock),cafe=createCafeMotion(stage,layout.cafe,cafeGlass),lift=createLiftMotion(stage,layout.lift),liftLed=createLiftLed(stage,layout.lift,{});
  // Gallery canvases and screen thumbnails now own the pixels they use.
  // Release full-size source photographs, including products later removed.
  assets.clear();
  await stage.prepareArchitecture();
  return{
    prepareProducts(){media.flush();},startProducts(){productsActive=true;},get productImages(){return media.state;},
    get needsFrame(){return panorama.needsFrame;},
    // Slow image batches must not cancel the replacement still being baked.
    // Their decoded pictures stay queued until a complete view is visible.
    updateProducts(now){if(productsActive&&!stage.needsFrame&&now-lastProducts>=.75&&media.flush()){lastProducts=now;stage.invalidate({retain:true,preserveMotion:true});}},
    refreshProducts(){if(productLabels.refresh())stage.invalidate({retain:true});},
    update(sim,dt,time=0){
      doors.update(sim,dt);infoMotion.update(sim.time);readerCups.update(sim.cafe,sim.time);glow.update(time);totems.update(time);cafe.update(sim.time);lift.update(sim.lift.state);weather.update(dt);facade.update();panorama.update(dt);ceiling.update(dt);roofLed.update(dt);liftLed.update(dt);
    },
    setPlayback(active){facade.setPlayback(active);panorama.setPlayback(active);ceiling.setPlayback(active);roofLed.setPlayback(active);liftLed.setPlayback(active);},
    get facade(){return facade.state;},get panorama(){return panorama.state;},get liftLed(){return liftLed.state;},setLiftLed(settings){return liftLed.setSettings(settings);},get roofLed(){return roofLed.state;},setRoofLed(enabled){roofLed.setEnabled(enabled);},get ceiling(){return ceiling.state;},setCeiling(mode){ceiling.setMode(mode);},seekCeiling(seconds){ceiling.seek(seconds);},
    dispose(){media.dispose();doors.dispose();infoMotion.dispose();readerCups.dispose();glow.dispose();totems.dispose();facade.dispose();panorama.dispose();ceiling.dispose();roofLed.dispose();liftLed.dispose();cafe.dispose();lift.dispose();weather.dispose();landscape.dispose();},
    get holiday(){return glow.state;},get totems(){return totems.state;},get cafe(){return cafe.state;},
  };
}

function createEntranceAndGlazing(stage,glazing){
  const upperPanes=glazing.filter(p=>p.kind==='upper');glazing=glazing.filter(p=>p.kind!=='upper');
  const entrance={x:0,z:ENTRANCE_Z,angle:0,w:2.1,h:3.62,travel:2.2,open:0};
  const frame=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshLambertMaterial({color:'#b5965d'}),10);
  const entranceMaterial=glassMaterial({color:'#c6dedb',opacity:.11,reflection:.09});
  // All shop and entrance glazing shares the live pass: moving visitors stay
  // visible behind every pane and receive the same tint as the architecture.
  const shopGlass=new T.InstancedMesh(new T.PlaneGeometry(1,1),entranceMaterial,glazing.length);
  const upperMaterial=glassMaterial();
  // The cafe's side panes taper to its sloping roof. Merge their actual corners
  // with the ordinary rectangular glazing so the whole envelope stays one draw.
  const upperPositions=[];
  for(const p of upperPanes){
    const points=p.points||[[-.5,-.5,0],[.5,-.5,0],[.5,.5,0],[-.5,.5,0]].map(v=>new T.Vector3(...v).applyMatrix4(p.matrix).toArray());
    for(const i of[0,1,2,0,2,3])upperPositions.push(...points[i]);
  }
  const upperGeometry=new T.BufferGeometry();upperGeometry.setAttribute('position',new T.Float32BufferAttribute(upperPositions,3));upperGeometry.computeVertexNormals();
  const upperGlass=new T.Mesh(upperGeometry,upperMaterial);upperGlass.name='Upper floor perimeter glass';
  const markedPanes=glazing.filter(p=>p.marking);
  const shopMarkings=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:'#e4e6d9',opacity:.45,transparent:true,side:T.DoubleSide,depthWrite:false}),markedPanes.length);
  glazing.forEach((pane,i)=>shopGlass.setMatrixAt(i,pane.matrix));shopGlass.instanceMatrix.needsUpdate=true;
  markedPanes.forEach((pane,i)=>shopMarkings.setMatrixAt(i,pane.marking));shopMarkings.instanceMatrix.needsUpdate=true;
  shopGlass.userData.panes=glazing.map(({shopId,kind})=>({shopId,kind}));
  const entryGlass=new T.InstancedMesh(new T.PlaneGeometry(1,1),entranceMaterial,2);
  const sidelights=new T.InstancedMesh(new T.PlaneGeometry(1,1),entranceMaterial,3);
  const markings=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:'#e4e6d9',opacity:.45,transparent:true,side:T.DoubleSide,depthWrite:false}),4);
  frame.name='Entrance sliding door frames';shopGlass.name='Shop fixed glazing';shopMarkings.name='Shop glass markings';entryGlass.name='Entry glazing';sidelights.name='Entrance fixed glazing';markings.name='Entrance glass markings';
  const meshes=[frame,shopGlass,shopMarkings,entryGlass,sidelights,markings,upperGlass];
  for(const mesh of meshes){mesh.frustumCulled=false;stage.life.add(mesh);}
  const o=new T.Object3D();
  function fixedPane(mesh,x,y,z,w,h,index){o.position.set(x,y,ENTRANCE_Z+z);o.rotation.set(0,0,0);o.scale.set(w,h,1);o.updateMatrix();mesh.setMatrixAt(index,o.matrix);}
  for(const [i,side] of[-1,1].entries())fixedPane(sidelights,side*3.005,2.305,.16,1.51,4.23,i);
  fixedPane(sidelights,0,4.1,.16,4.3,.64,2);sidelights.instanceMatrix.needsUpdate=true;
  for(const [i,side] of[-1,1].entries())fixedPane(markings,side*3.005,1.45,.17,1.51,.028,i);
  function update(sim,dt){
    frame.count=entryGlass.count=0;markings.count=2;
    entrance.open+=(Number(sim.entryOpen)-entrance.open)*Math.min(1,dt*5.5);
    const piece=(mesh,x,y,z,w,h,d)=>{o.position.set(x,y,ENTRANCE_Z+z);o.rotation.set(0,0,0);o.scale.set(w,h,d);o.updateMatrix();mesh.setMatrixAt(mesh.count++,o.matrix);};
    for(const side of[-1,1]){
      const x=side*(entrance.w/2+.025+entrance.open*entrance.travel),z=-.08;
      piece(entryGlass,x,entrance.h/2,z,entrance.w,entrance.h,1);
      for(const dx of[-entrance.w/2,entrance.w/2])piece(frame,x+dx,entrance.h/2,z,.055,entrance.h,.07);
      for(const y of[.12,entrance.h-.04])piece(frame,x,y,z,entrance.w,y<1?.1:.055,.07);
      piece(markings,x,1.45,z+.01,entrance.w-.07,.028,1);
      piece(frame,x-side*entrance.w*.41,1.55,z+.06,.035,.4,.045);
    }
    for(const mesh of[frame,entryGlass,markings])mesh.instanceMatrix.needsUpdate=true;
  }
  return{update,dispose(){for(const mesh of meshes){stage.life.remove(mesh);mesh.geometry.dispose();}for(const material of new Set(meshes.map(mesh=>mesh.material)))material.dispose();}};
}
