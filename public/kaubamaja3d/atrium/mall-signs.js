import * as T from '../vendor/three.module.min.js';
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js';

const width=1536,height=288,worldWidth=6,worldHeight=1.125;
function canvas(w=width){const c=document.createElement('canvas');c.width=w;c.height=height;return c;}
function texture(c){const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}
function lettering(name,hasLogo,worldWidth=6){
  const width=Math.round(1536*worldWidth/6),c=canvas(width),ctx=c.getContext('2d'),text=(name||'').trim().toLocaleUpperCase('et');
  const logoWidth=hasLogo?256:0,gap=hasLogo?70:0,available=width-80-logoWidth-gap;
  function font(size){ctx.font=`650 ${size}px Archivo,Arial`;ctx.letterSpacing=`${size*.025}px`;}
  function fit(lines){
    let size=lines.length===1?224:154;
    font(size);const metrics=lines.map(line=>ctx.measureText(line));
    const inkHeight=metrics.reduce((sum,m)=>sum+m.actualBoundingBoxAscent+m.actualBoundingBoxDescent,0);
    size*=Math.min(1,available/Math.max(1,...metrics.map(m=>m.width)),(height-40-(lines.length-1)*24)/Math.max(1,inkHeight));
    return size;
  }
  let lines=[text];const words=text.split(/\s+/);
  if(words.length>1&&fit(lines)<155){
    let best=null;
    for(let i=1;i<words.length;i++){
      const split=[words.slice(0,i).join(' '),words.slice(i).join(' ')],size=fit(split);
      if(!best||size>best.size)best={lines:split,size};
    }
    lines=best.lines;
  }
  const size=fit(lines);font(size);
  const metrics=lines.map(line=>ctx.measureText(line));
  const textWidth=Math.max(...metrics.map(m=>m.width));
  const inkHeights=metrics.map(m=>m.actualBoundingBoxAscent+m.actualBoundingBoxDescent);
  const lineGap=lines.length===2?24:0,totalHeight=inkHeights.reduce((sum,h)=>sum+h,0)+lineGap*(lines.length-1);
  const left=(width-textWidth-logoWidth-gap)/2,textX=left+logoWidth+gap+textWidth/2;
  ctx.fillStyle='#ffffff';ctx.textAlign='center';ctx.textBaseline='alphabetic';
  let top=(height-totalHeight)/2;
  lines.forEach((line,i)=>{ctx.fillText(line,textX,top+metrics[i].actualBoundingBoxAscent);top+=inkHeights[i]+lineGap;});
  return{canvas:c,logoX:(left+logoWidth/2)/width*worldWidth-worldWidth/2};
}

// Extrude only the letter outlines. The high-resolution face stays smooth;
// the solid metal returns give the lettering real depth in oblique views.
function letterEdges(source,back,front,worldWidth=6){
  const c=document.createElement('canvas');c.width=Math.round(source.width/2);c.height=144;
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
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.computeVertexNormals();
  return geometry;
}

export function buildShopSign(root,shop,logo){
  // Unpublished shops keep their unfinished facade without branded signage.
  if(shop.status!=='open')return null;
  const group=new T.Group();group.position.set(shop.x,4.64,shop.z);group.rotation.y=shop.angle;root.add(group);
  function mesh(geometry,material,x=0,y=0,z=0){
    const m=new T.Mesh(geometry,material);m.position.set(x,y,z);
    Object.assign(m.userData,{kind:'shop-sign',shopId:shop.id,ownedMaterial:true});group.add(m);return m;
  }
  const worldWidth=shop.signWidth||6,letters=lettering(shop.name,!!logo,worldWidth),face=texture(letters.canvas);
  const halo=canvas(letters.canvas.width),ctx=halo.getContext('2d');
  ctx.shadowColor='#ffe4ad';ctx.shadowBlur=15;ctx.drawImage(letters.canvas,0,0);
  mesh(new T.PlaneGeometry(worldWidth,worldHeight),new T.MeshBasicMaterial({map:texture(halo),color:'#f4d49b',transparent:true,opacity:.32,depthWrite:false}),0,0,.35);
  const back=.38,front=.51;
  mesh(letterEdges(letters.canvas,back,front,worldWidth),new T.MeshStandardMaterial({color:'#a48e62',metalness:.45,roughness:.4}));
  mesh(new T.PlaneGeometry(worldWidth,worldHeight),new T.MeshStandardMaterial({map:face,emissiveMap:face,color:'#f7eed5',emissive:'#ffe4b2',emissiveIntensity:.65,alphaTest:.35,roughness:.4,metalness:.08}),0,0,front);
  if(logo){
    mesh(new RoundedBoxGeometry(1.04,1.04,.15,2,.045),new T.MeshStandardMaterial({color:'#b5965d',metalness:.5,roughness:.35}),letters.logoX,0,.425);
    const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d');
    ctx.fillStyle='#f6f1e4';ctx.fillRect(0,0,512,512);
    const scale=Math.min(464/logo.width,464/logo.height);ctx.drawImage(logo,(512-logo.width*scale)/2,(512-logo.height*scale)/2,logo.width*scale,logo.height*scale);
    const map=texture(c);
    mesh(new T.PlaneGeometry(.94,.94),new T.MeshStandardMaterial({map,emissiveMap:map,emissive:'#ffffff',emissiveIntensity:.22,roughness:.35}),letters.logoX,0,.505);
  }
  return group;
}
