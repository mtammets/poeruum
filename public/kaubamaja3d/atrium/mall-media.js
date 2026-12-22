import * as T from '../vendor/three.module.min.js';

export const yieldToBrowser=()=>globalThis.scheduler?.yield?globalThis.scheduler.yield():new Promise(resolve=>setTimeout(resolve,0));

export function productImageSources(value){
  if(!value)return[];
  try{
    const url=new URL(value);
    // These are the responsive files made by Poeruum's product uploader.
    // Small originals can omit the medium file, so retain the original fallback.
    if(url.protocol==='https:'&&url.hostname.endsWith('.supabase.co')&&!url.search&&
      /^\/storage\/v1\/object\/public\/product-images\/[^/]+\/[^/]+\/master\.(webp|jpe?g|png)$/i.test(url.pathname)){
      url.pathname=url.pathname.replace(/\/master\./i,'/medium.');return[url.href,value];
    }
  }catch{/* Relative and external images keep their published URL. */}
  return[value];
}

function decodedImage(url,timeout){
  return new Promise(resolve=>{
    const img=new Image();let done=false;
    const finish=(value,timedOut=false)=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;if(!value)img.src='';resolve({image:value,timedOut});};
    const timer=setTimeout(()=>finish(null,true),Math.max(1,timeout));
    img.crossOrigin='anonymous';img.decoding='async';
    img.onload=async()=>{try{await img.decode?.();finish(img);}catch{finish(null);}};
    img.onerror=()=>finish(null);img.src=url;
  });
}

export async function loadMallImage(url,{product=false,timeout=8000}={}){
  const sources=product?productImageSources(url):url?[url]:[],end=performance.now()+timeout;
  for(let i=0;i<sources.length;i++){
    const remaining=end-performance.now();if(remaining<=0)break;
    const result=await decodedImage(sources[i],remaining);
    if(result.image)return result.image;
    // A slow connection cannot benefit from restarting a larger download.
    // Only a missing or undecodable variant should fall back to the original.
    if(result.timedOut)break;
  }
  return null;
}

export async function loadArtworkTexture(url,scale=1,{bitmap:preferBitmap=false}={}){
  const image=await loadMallImage(url);if(!image)throw Error('Artwork unavailable');
  const width=Math.max(1,Math.round(image.width*scale)),height=Math.max(1,Math.round(image.height*scale));
  let texture;
  if((scale<1||preferBitmap)&&globalThis.createImageBitmap){
    try{
      const bitmap=await createImageBitmap(image,{resizeWidth:width,resizeHeight:height,resizeQuality:'high',imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
      if(bitmap.width===width&&bitmap.height===height){
        texture=new T.Texture(bitmap);texture.flipY=false;texture.addEventListener('dispose',()=>bitmap.close());
      }else bitmap.close();
    }catch{/* Canvas fallback supports browsers without bitmap resize options. */}
  }
  if(!texture&&(scale<1||preferBitmap)){
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d');context.imageSmoothingQuality='high';context.drawImage(image,0,0,width,height);
    texture=new T.CanvasTexture(canvas);texture.addEventListener('dispose',()=>{canvas.width=canvas.height=0;});
  }
  // Once copied, release the decoded source rather than retaining both the
  // original image and its bitmap/canvas throughout startup.
  if(texture)image.src='';
  texture||=new T.Texture(image);texture.needsUpdate=true;texture.colorSpace=T.NoColorSpace;
  texture.anisotropy=4;texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  return texture;
}

export async function warmSceneTextures(renderer,...scenes){
  const textures=new Set();
  for(const scene of scenes)scene.traverse(o=>{
    for(const material of(Array.isArray(o.material)?o.material:o.material?[o.material]:[])){
      for(const value of Object.values(material))if(value?.isTexture)textures.add(value);
      for(const uniform of Object.values(material.uniforms||{}))if(uniform.value?.isTexture)textures.add(uniform.value);
    }
  });
  let started=performance.now();
  for(const texture of textures){
    if(texture.isVideoTexture||texture.isRenderTargetTexture)continue;
    await texture.image?.decode?.().catch(()=>{});
    renderer.initTexture(texture);
    if(performance.now()-started>4){await yieldToBrowser();started=performance.now();}
  }
}
