import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createProductMedia} from '../public/kaubamaja3d/atrium/mall-product-media.js';
import {loadMallImage,loadArtworkTexture} from '../public/kaubamaja3d/atrium/mall-media.js';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
const gallery=count=>Array.from({length:count},(_,i)=>({product:{image:`image-${i}`}}));

test('gallery construction does not wait for photos and limits simultaneous downloads',async()=>{
  const frames=gallery(9),requests=[],resolvers=[];
  const media=createProductMedia(frames,{load:url=>{requests.push(url);return new Promise(resolve=>resolvers.push(resolve));}});
  assert.equal(media.state.total,9);assert.equal(media.flush(),false);
  await tick();assert.equal(requests.length,4);
  resolvers[0]({width:100});await tick();assert.equal(requests.length,5);
  assert.equal(media.state.pending,8);media.dispose();
});

test('phone startup bounds decoded photos until their canvases can accept them',async()=>{
 const frames=gallery(30);let loaded=0,painted=0;
 const media=createProductMedia(frames,{bufferLimit:8,load:async()=>{loaded++;return{width:100};}});
 await tick();assert.equal(loaded,8,'Download completion must not decode the entire catalogue during startup');
 assert.equal(media.flush(),false);await tick();assert.equal(loaded,8);
 frames.forEach(frame=>media.bind(frame,()=>painted++));
 while(painted<frames.length){assert.equal(media.flush(),true);await tick();assert.ok(loaded-painted<=8);}
 assert.equal(loaded,30);assert.equal(media.state.applied,30);assert.equal(media.state.pending,0);media.dispose();
});

test('decoded pictures paint only on a flush, including pictures ready before their frame is bound',async()=>{
  const frames=gallery(3),painted=[],image={width:100};
  const media=createProductMedia(frames,{load:async()=>image});
  await tick();assert.equal(media.flush(),false);
  for(const frame of frames)media.bind(frame,value=>painted.push(value));
  assert.equal(painted.length,0);assert.equal(media.flush(),true);
  assert.deepEqual(painted,[image,image,image]);assert.equal(media.flush(),false);
  assert.deepEqual(media.state,{total:3,pending:0,applied:3,failed:0});media.dispose();
});

test('a failed image releases its download slot and paints a fallback once',async()=>{
  const frames=gallery(3),painted=[];let calls=0;
  const media=createProductMedia(frames,{limit:1,load:async()=>{if(calls++===0)throw Error('Unavailable');return{width:100};}});
  frames.forEach(frame=>media.bind(frame,value=>painted.push(value)));
  await tick();assert.equal(calls,3);assert.equal(media.flush(),true);
  assert.equal(painted[0],null);assert.equal(painted.length,3);assert.equal(media.state.failed,1);
  assert.equal(media.flush(),false);media.dispose();
});

test('rebuilding a mall releases old photos and ignores late downloads',async()=>{
  const frames=gallery(6),resolvers=[];let painted=0,calls=0;
  const media=createProductMedia(frames,{load:()=>{calls++;return new Promise(resolve=>resolvers.push(resolve));}});
  frames.forEach(frame=>media.bind(frame,()=>painted++));await tick();media.dispose();
  for(const resolve of resolvers)resolve({width:100});await tick();
  assert.equal(calls,4);assert.equal(painted,0);assert.equal(media.flush(),false);
  assert.deepEqual(media.state,{total:0,pending:0,applied:0,failed:0});
});

test('a slow responsive image gets the full timeout and never restarts a larger original',async t=>{
  const requested=[];
  class Image{set src(value){if(value)requested.push(value);}}
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'Image');
  Object.defineProperty(globalThis,'Image',{value:Image,configurable:true});
  t.after(()=>{if(descriptor)Object.defineProperty(globalThis,'Image',descriptor);else delete globalThis.Image;});
  const url='https://example.supabase.co/storage/v1/object/public/product-images/store/image/master.webp';
  const result=await loadMallImage(url,{product:true,timeout:30});
  assert.equal(result,null);assert.deepEqual(requested,[url.replace('/master.','/medium.')]);
});

function replaceGlobals(t,values){
 const originals=new Map(Object.keys(values).map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 for(const [name,value] of Object.entries(values))Object.defineProperty(globalThis,name,{value,configurable:true});
 t.after(()=>{for(const [name,descriptor] of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}});
}
class ArtworkImage{
 width=1568;height=608;
 set src(value){if(value)queueMicrotask(()=>this.onload?.());}
 async decode(){}
}

test('pre-sized phone artwork keeps bitmap upload, orientation and disposal without another resize',async t=>{
 let options,closed=0;
 const bitmap={width:1568,height:608,close(){closed++;}};
 replaceGlobals(t,{Image:ArtworkImage,createImageBitmap:async(image,value)=>{assert.ok(image instanceof ArtworkImage);options=value;return bitmap;}});
 const texture=await loadArtworkTexture('/rooms-small.webp',1,{bitmap:true});
 assert.equal(texture.image,bitmap);assert.equal(texture.flipY,false);
 assert.equal(options.resizeWidth,1568);assert.equal(options.resizeHeight,608);assert.equal(options.imageOrientation,'flipY');
 texture.dispose();assert.equal(closed,1);
});

test('pre-sized phone artwork retains the canvas fallback when bitmap options are unavailable',async t=>{
 const draws=[],canvas={width:0,height:0,getContext:()=>({drawImage(...args){draws.push(args);}})};
 replaceGlobals(t,{Image:ArtworkImage,createImageBitmap:async()=>{throw Error('Unsupported');},document:{createElement:()=>canvas}});
 const texture=await loadArtworkTexture('/rooms-small.webp',1,{bitmap:true});
 assert.equal(texture.image,canvas);assert.equal(texture.isCanvasTexture,true);assert.equal(texture.flipY,true);
 assert.equal(canvas.width,1568);assert.equal(canvas.height,608);assert.equal(draws.length,1);
 texture.dispose();assert.equal(canvas.width,0);assert.equal(canvas.height,0);
});
