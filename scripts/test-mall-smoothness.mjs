import assert from 'node:assert/strict';
import {test} from 'node:test';
import {nextFrameDeadline} from '../public/kaubamaja3d/atrium/mall-frame-clock.js';
import {productImageSources,loadMallImage} from '../public/kaubamaja3d/atrium/mall-media.js';
import {createQualityPolicy} from '../public/kaubamaja3d/atrium/mall-quality.js';
import {CinemaRenderer} from '../public/kaubamaja3d/atrium/mall-cinema-renderer.js';
import {backgroundKey} from '../public/kaubamaja3d/atrium/mall-camera-view.js';

test('30 fps holds its phase through refresh timestamp jitter on 30, 60, 90 and 120 Hz displays',()=>{
 for(const hz of[30,60,90,120]){
  let deadline=0;const frames=[];
  for(let i=0;i<hz*30;i++){
   const now=i*1000/hz+Math.sin(i*1.7)*1.8,next=nextFrameDeadline(now,deadline);
   if(next!==null){frames.push(now);deadline=next;}
  }
  assert.ok(Math.abs(frames.length-900)<=1,`${hz} Hz: ${frames.length} rendered frames`);
  const intervals=frames.slice(1).map((v,i)=>v-frames[i]);
  assert.ok(Math.max(...intervals)<38);assert.ok(Math.min(...intervals)>28);
 }
});

test('a long stall never triggers a burst of catch-up renders',()=>{
 let deadline=nextFrameDeadline(0,0);
 deadline=nextFrameDeadline(200,deadline);
 assert.equal(nextFrameDeadline(216.67,deadline),null);
 assert.ok(nextFrameDeadline(233.34,deadline)>233.34);
 assert.ok(nextFrameDeadline(60000,deadline)>60000);
});

test('responsive photo candidates apply only to known public uploader files',()=>{
 const image='https://example.supabase.co/storage/v1/object/public/product-images/store/image/master.webp';
 assert.deepEqual(productImageSources(image),[image.replace('master.webp','medium.webp'),image]);
 for(const url of['/images/master.jpg','https://other.example/master.jpg',image+'?token=signed',image.replace('/product-images/','/other-bucket/')])assert.deepEqual(productImageSources(url),[url]);
 assert.deepEqual(productImageSources(null),[]);
});

test('a missing responsive variant falls back to the original and waits for image decoding',async t=>{
 const requested=[];let decoded=false;
 class Image{
  set src(value){if(!value)return;requested.push(value);queueMicrotask(()=>value.includes('/medium.')?this.onerror?.():this.onload?.());}
  async decode(){await new Promise(resolve=>setTimeout(resolve,2));decoded=true;}
 }
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'Image');
 Object.defineProperty(globalThis,'Image',{value:Image,configurable:true});
 t.after(()=>{if(descriptor)Object.defineProperty(globalThis,'Image',descriptor);else delete globalThis.Image;});
 const url='https://example.supabase.co/storage/v1/object/public/product-images/store/image/master.jpg';
 const result=await loadMallImage(url,{product:true});assert.ok(result);assert.equal(decoded,true);
 assert.deepEqual(requested,[url.replace('/master.','/medium.'),url]);
});

test('device texture budgets reduce decoded atlas area without reducing desktop artwork',()=>{
 const desktop=createQualityPolicy().current,tablet=createQualityPolicy({touch:true,shortEdge:834}).current,
  phone=createQualityPolicy({touch:true,shortEdge:390}).current,low=createQualityPolicy({touch:true,shortEdge:390,memory:2}).current;
 assert.equal(desktop.artworkScale,1);assert.equal(phone.artworkScale**2,.0625);
 assert.ok(tablet.artworkScale<desktop.artworkScale);assert.equal(low.artworkScale,phone.artworkScale);
});

test('cinema depth readback is asynchronous and stale completion cannot attach to a replacement',async()=>{
 const cinema=Object.create(CinemaRenderer.prototype),shot={id:'plate',x:0,z:0,height:1,offset:[0,1,2],fov:60,perspective:true};
 let resolve,reads=0;const gate=new Promise(r=>{resolve=r;});
 cinema.aspect=()=>16/9;cinema.cache=new Map();
 cinema.renderer={getRenderTarget:()=>null,setRenderTarget(){},clear(){},render(){},readRenderTargetPixels(){throw Error('Blocking read');},
  readRenderTargetPixelsAsync(target,x,y,w,h,data){reads++;data[0]=1;return gate;}};
 const entry={shot,target:{depthTexture:{}}};cinema.cache.set(backgroundKey(shot),entry);
 cinema.readDepth(entry);assert.equal(reads,1);assert.equal(entry.depthPending,true);assert.equal(entry.cinemaDepth,undefined);
 cinema.cache.set(backgroundKey(shot),{shot});resolve();await entry.depthReady;
 assert.equal(entry.depthPending,false);assert.equal(entry.cinemaDepth,undefined);
 cinema.depthTarget.dispose();cinema.depthMaterial.dispose();
});

test('a late photo rebuilds cinematic backgrounds without restarting the camera movement',()=>{
 const cinema=Object.create(CinemaRenderer.prototype);let disposed=0;
 Object.assign(cinema,{requests:new Map([['next',{}]]),pending:{token:1},proxies:new Map([['view',{geometry:{dispose(){disposed++;}}}]]),current:'view',shotId:'tour:shop',age:2.75});
 cinema.reset({preserveMotion:true});
 assert.equal(disposed,1);assert.equal(cinema.requests.size,0);assert.equal(cinema.pending,null);assert.equal(cinema.proxies.size,0);
 assert.equal(cinema.shotId,'tour:shop');assert.equal(cinema.age,2.75);
 cinema.reset();assert.equal(cinema.shotId,null);assert.equal(cinema.age,0);
});
