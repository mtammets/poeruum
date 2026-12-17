import * as T from '../vendor/three.module.min.js';
import {galleryWalls,FRAME_EDGE,WALL_SKIM} from './mall-gallery-layout.js';
import {letterEdges} from './mall-signs.js';

const pixelsPerUnit=256;

function lettering(name,width,height){
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(width*pixelsPerUnit);canvas.height=Math.ceil(height*pixelsPerUnit);
  const ctx=canvas.getContext('2d'),text=name.trim().replace(/\s+/g,' ');
  const font=size=>{ctx.font=`450 ${size}px Archivo,Arial,sans-serif`;ctx.letterSpacing=`${size*.05}px`;};
  font(100);const cap=ctx.measureText('H').actualBoundingBoxAscent;
  let size=Math.min(.34,height*.65)*pixelsPerUnit*100/cap;
  for(let i=0;i<3;i++){
    font(size);const m=ctx.measureText(text),factor=Math.min(1,(width-.16)*pixelsPerUnit/Math.max(1,m.width,m.actualBoundingBoxLeft+m.actualBoundingBoxRight),height*.82*pixelsPerUnit/Math.max(1,m.actualBoundingBoxAscent+m.actualBoundingBoxDescent));
    if(factor>=.9999)break;size*=factor;
  }
  font(size);const m=ctx.measureText(text);
  ctx.fillStyle='#ffffff';ctx.textBaseline='alphabetic';
  ctx.fillText(text,(canvas.width-m.actualBoundingBoxRight+m.actualBoundingBoxLeft)/2,(canvas.height+m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
  return canvas;
}

// Set the name directly into the plaster above the product row. A long
// L-shaped shop gets one centred wordmark in each arm, at the same height.
export function buildWallBranding(root,shop){
  if(shop.status!=='open'||!shop.name?.trim())return[];
  const faces=galleryWalls(shop).filter(w=>shop.corner||w.id==='rear'),signs=[];
  for(const wall of faces){
    const top=Math.max(0,...shop.gallery.filter(f=>f.wall===wall.id).map(f=>f.y+f.height/2+FRAME_EDGE));
    const lower=Math.max(3.64,top+.12),upper=4.9,height=Math.min(.72,upper-lower);
    if(height<=0)continue;
    const width=Math.min(wall.length-.8,shop.corner?5.4:4),y=Math.max(lower+height/2,Math.min(4.12,upper-height/2));
    const nx=Math.sin(wall.rotation),nz=Math.cos(wall.rotation),mount=wall.thickness/2+WALL_SKIM+.008;
    const x=wall.x+nx*mount,z=wall.z+nz*mount,c=Math.cos(shop.angle),s=Math.sin(shop.angle);
    const group=new T.Group();group.name='Interior shop name: '+shop.name+' / '+wall.id;
    group.position.set(shop.x+c*x+s*z,y,shop.z-s*x+c*z);group.rotation.y=shop.angle+wall.rotation;
    Object.assign(group.userData,{kind:'interior-shop-sign',shopId:shop.id,wallId:wall.id,text:shop.name,width,height,productTop:top});
    const source=lettering(shop.name,width,height),map=new T.CanvasTexture(source);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const edge=new T.Mesh(letterEdges(source,0,.018,width,height),new T.MeshStandardMaterial({color:'#ad966a',metalness:.45,roughness:.5}));
    const face=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshStandardMaterial({map,color:'#294638',alphaTest:.35,metalness:.12,roughness:.55}));
    face.position.z=.018;
    for(const [mesh,part]of[[edge,'edge'],[face,'face']]){
      Object.assign(mesh.userData,{kind:'interior-shop-sign',shopId:shop.id,part,ownedMaterial:true});group.add(mesh);
    }
    root.add(group);signs.push(group);
  }
  return signs;
}
