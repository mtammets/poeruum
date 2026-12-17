import * as T from '../vendor/three.module.min.js';
import {SHOP_SIGN,shopSignFaces} from './mall-shopfront.js';

const pixelsPerUnit=256;
function canvas(width,height){const c=document.createElement('canvas');c.width=width;c.height=height;return c;}
function texture(c){const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}

export function createSignLettering(name,faceWidth,fitWidth=faceWidth){
  const c=canvas(Math.round(faceWidth*pixelsPerUnit),Math.round(SHOP_SIGN.height*pixelsPerUnit)),ctx=c.getContext('2d');
  const text=(name||'').trim().replace(/\s+/g,' ').toLocaleUpperCase('et');
  const available=(fitWidth-2*SHOP_SIGN.padding)*pixelsPerUnit,maxHeight=SHOP_SIGN.textHeight*pixelsPerUnit;
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
  const font=size=>{ctx.font=`650 ${size}px Archivo,Arial`;ctx.letterSpacing=`${size*.02}px`;};
  const ink=m=>({width:m.actualBoundingBoxLeft+m.actualBoundingBoxRight,height:m.actualBoundingBoxAscent+m.actualBoundingBoxDescent});
  font(100);const cap=ink(ctx.measureText('H')).height;
  function fit(lines){
    const gap=lines.length>1?.10*pixelsPerUnit:0;
    let size=(lines.length>1?.30:.52)*pixelsPerUnit*100/cap;
    for(let i=0;i<3;i++){
      font(size);const metrics=lines.map(line=>ctx.measureText(line)),bounds=metrics.map(ink);
      const factor=Math.min(1,available/Math.max(1,...bounds.map(b=>b.width)),
        (maxHeight-gap*(lines.length-1))/Math.max(1,bounds.reduce((sum,b)=>sum+b.height,0)));
      if(factor>=.9999)break;size*=factor;
    }
    font(size);return{size,gap,metrics:lines.map(line=>ctx.measureText(line)),capHeight:cap*size/100/pixelsPerUnit};
  }
  let lines=[text],fitted=fit(lines);const words=text.split(' ');
  if(words.length>1&&fitted.capHeight<.36){
    const candidates=[];
    for(let i=1;i<words.length;i++){
      const candidate=[words.slice(0,i).join(' '),words.slice(i).join(' ')],layout=fit(candidate);
      const widths=layout.metrics.map(m=>ink(m).width),balance=Math.abs(widths[0]-widths[1]);
      candidates.push({lines:candidate,layout,balance});
    }
    const largest=Math.max(...candidates.map(c=>c.layout.size));
    const best=candidates.filter(c=>c.layout.size>=largest*.95).sort((a,b)=>a.balance-b.balance)[0];
    lines=best.lines;fitted=best.layout;
  }
  font(fitted.size);
  // Canvas engines differ in whether letterSpacing is included in ink metrics.
  // Measure each rendered line once, then place those actual pixels centrally.
  const rendered=lines.map((line,i)=>{
    const layer=canvas(c.width,c.height),draw=layer.getContext('2d'),m=fitted.metrics[i];
    draw.font=ctx.font;draw.letterSpacing=ctx.letterSpacing;draw.textBaseline='alphabetic';draw.fillStyle='#ffffff';
    draw.fillText(line,(c.width-m.actualBoundingBoxRight+m.actualBoundingBoxLeft)/2,
      (c.height-ink(m).height)/2+m.actualBoundingBoxAscent);
    const pixels=draw.getImageData(0,0,c.width,c.height).data;
    let x0=c.width,y0=c.height,x1=-1,y1=-1;
    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(pixels[(y*c.width+x)*4+3]){
      x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
    }
    return{layer,x:x0,y:y0,width:Math.max(0,x1-x0+1),height:Math.max(0,y1-y0+1)};
  });
  const gap=Math.round(fitted.gap),total=rendered.reduce((sum,r)=>sum+r.height,0)+gap*(rendered.length-1);
  // Raster bounds include pixel rounding that is absent from font metrics.
  const scale=Math.min(1,available/Math.max(1,...rendered.map(r=>r.width)),maxHeight/Math.max(1,total));
  let top=(c.height-total*scale)/2;
  for(const r of rendered){
    const width=r.width*scale,height=r.height*scale;
    if(width&&height)ctx.drawImage(r.layer,r.x,r.y,r.width,r.height,(c.width-width)/2,top,width,height);
    top+=(r.height+gap)*scale;
  }
  return{canvas:c,lines,fontSize:fitted.size};
}

// Thin metal returns retain dimensional lettering without a heavy double edge.
export function letterEdges(source,back,front,worldWidth,worldHeight=SHOP_SIGN.height){
  const c=canvas(Math.round(source.width/2),Math.round(source.height/2));
  const ctx=c.getContext('2d');ctx.drawImage(source,0,0,c.width,c.height);
  const pixels=ctx.getImageData(0,0,c.width,c.height).data,positions=[];
  const solid=(x,y)=>x>=0&&y>=0&&x<c.width&&y<c.height&&pixels[(y*c.width+x)*4+3]>100;
  const quad=(a,b,c,d)=>positions.push(...a,...b,...c,...a,...c,...d);
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
    if(!solid(x,y))continue;
    const x0=x/c.width*worldWidth-worldWidth/2,x1=(x+1)/c.width*worldWidth-worldWidth/2;
    const y0=worldHeight/2-y/c.height*worldHeight,y1=worldHeight/2-(y+1)/c.height*worldHeight;
    if(!solid(x,y-1))quad([x0,y0,back],[x0,y0,front],[x1,y0,front],[x1,y0,back]);
    if(!solid(x,y+1))quad([x0,y1,back],[x1,y1,back],[x1,y1,front],[x0,y1,front]);
    if(!solid(x-1,y))quad([x0,y0,back],[x0,y1,back],[x0,y1,front],[x0,y0,front]);
    if(!solid(x+1,y))quad([x1,y0,back],[x1,y0,front],[x1,y1,front],[x1,y1,back]);
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.computeVertexNormals();return geometry;
}

export function buildShopSign(root,shop,face=shopSignFaces(shop)[0]){
  if(shop.status!=='open')return null;
  const group=new T.Group();group.position.set(face.x,SHOP_SIGN.center,face.z);group.rotation.y=face.angle;root.add(group);
  Object.assign(group.userData,{kind:'shop-sign-group',shopId:shop.id,faceWidth:face.width});
  function mesh(geometry,material,z,part){
    const m=new T.Mesh(geometry,material);m.position.z=z;
    Object.assign(m.userData,{kind:'shop-sign',part,shopId:shop.id,ownedMaterial:true});group.add(m);return m;
  }
  // All faces of one tenant retain the same type size; each is centred on its
  // own physical fascia, independent of the position of the entrance.
  const fitWidth=Math.min(...shopSignFaces(shop).map(f=>f.width));
  const letters=createSignLettering(shop.name,face.width,fitWidth),map=texture(letters.canvas);
  const halo=canvas(letters.canvas.width,letters.canvas.height),ctx=halo.getContext('2d');
  ctx.shadowColor='#ffe4ad';ctx.shadowBlur=8;ctx.drawImage(letters.canvas,0,0);
  mesh(new T.PlaneGeometry(face.width,SHOP_SIGN.height),new T.MeshBasicMaterial({map:texture(halo),color:'#f4d49b',transparent:true,opacity:.2,depthWrite:false}),.35,'halo');
  mesh(letterEdges(letters.canvas,.37,.43,face.width),new T.MeshStandardMaterial({color:'#a48e62',metalness:.45,roughness:.4}),0,'edge');
  mesh(new T.PlaneGeometry(face.width,SHOP_SIGN.height),new T.MeshStandardMaterial({map,emissiveMap:map,color:'#f7eed5',emissive:'#ffe4b2',emissiveIntensity:.65,alphaTest:.35,roughness:.4,metalness:.08}),.43,'face');
  return group;
}
