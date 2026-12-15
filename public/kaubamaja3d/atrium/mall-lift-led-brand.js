import * as T from '../vendor/three.module.min.js';

export async function liftBrandTexture(settings) {
  await document.fonts.load('600 64px Archivo').catch(()=>{});
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=1872;
  const c=canvas.getContext('2d');
  const center=(text,y,size,max=444)=>{
    c.font=`600 ${size}px Archivo, sans-serif`;
    const scale=Math.min(1,max/Math.max(1,c.measureText(text).width));
    c.save();c.translate(256,y);c.scale(scale,scale);c.fillText(text,0,0);c.restore();
  };
  c.textAlign='center';c.textBaseline='middle';
  let logo=null;
  if(settings.logoUrl){
    try{
      logo=await new Promise((resolve,reject)=>{
        const img=new Image(),timer=setTimeout(()=>{img.src='';reject(Error('Logo timed out'));},5000);
        img.crossOrigin='anonymous';img.onload=()=>{clearTimeout(timer);resolve(img);};img.onerror=()=>{clearTimeout(timer);reject(Error('Logo unavailable'));};img.src=settings.logoUrl;
      });
    }catch{/* Text branding remains available when a remote logo fails. */}
  }
  // Repeat at both floors. Each face has its own upright, unmirrored artwork.
  for(const [y,footer] of [[205,675],[960,1650]]){
    if(logo){const scale=Math.min(280/logo.width,200/logo.height);c.drawImage(logo,256-logo.width*scale/2,y-100,logo.width*scale,logo.height*scale);}
    else if(settings.brandName.toLowerCase()==='poeruum'){
      c.save();c.translate(156,y-100);c.scale(5,5);c.fillStyle='#265f43';c.beginPath();c.roundRect(0,0,40,40,11);c.fill();
      c.strokeStyle='#e5f25a';c.lineWidth=2.4;c.lineCap='round';c.lineJoin='round';
      for(const path of ['M10 16.5h20l-1.7 15H11.7L10 16.5Z','M14.8 18v-3.2C14.8 11.3 16.9 9 20 9s5.2 2.3 5.2 5.8V18','M15.5 22.2h9'])c.stroke(new Path2D(path));c.restore();
    }
    c.fillStyle='#f4f1e7';center(settings.brandName,y+155,62);
    const words=settings.message.split(/\s+/),lines=[];let line='';c.font='600 64px Archivo, sans-serif';
    for(const word of words){if(line&&c.measureText(line+' '+word).width>420){lines.push(line);line=word;}else line+=(line?' ':'')+word;}if(line)lines.push(line);
    const spacing=Math.min(68,180/lines.length);
    lines.forEach((text,i)=>center(text,y+(y>800?340:280)+i*spacing,Math.min(68,spacing-6)));
    c.fillStyle=settings.accent;center(settings.website,footer,34);
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.NoColorSpace;texture.anisotropy=2;
  return {texture,logoLoaded:!!logo||(!settings.logoUrl&&settings.brandName.toLowerCase()==='poeruum')};
}
