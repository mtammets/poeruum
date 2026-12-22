/* global window, document, Image */
import {chromium,devices} from '@playwright/test';
import {mkdir,readFile,readdir,writeFile,stat} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname)&&!new URL(origin).hostname.endsWith('.localhost'))throw Error('Use a local development server');
const output=new URL('../output/mall-opening-render/',import.meta.url),media=new URL('../public/kaubamaja3d/atrium/media/',import.meta.url);
await mkdir(output,{recursive:true});
const source=new URL('../public/kaubamaja3d/atrium/',import.meta.url),modules=new Map();
for(const name of await readdir(source))if(name.endsWith('.js'))modules.set(name,await readFile(new URL(name,source),'utf8'));
const fps=20,seconds=10,revision='v2';
const browser=process.argv.includes('--encode-only')?null:await chromium.launch({channel:'chrome',headless:true});
try{
  for(const mobile of(browser?[true,false]:[])){
    const name=mobile?'mobile':'desktop',folder=new URL(name+'/',output);await mkdir(folder,{recursive:true});
    const context=await browser.newContext({...(mobile?devices['iPhone 13']:{viewport:{width:1680,height:1050}}),deviceScaleFactor:mobile?3:2,serviceWorkers:'block'});
    try{
      await blockPreviewTelemetry(context);
      await context.route('**/api/mall/live',route=>route.fulfill({json:{version:1,state:'live',hall:0,stores:[],observedAt:new Date().toISOString()}}));
      await context.route('**/kaubamaja3d/atrium/*.js',async route=>{
        const name=new URL(route.request().url()).pathname.split('/').at(-1);let body=modules.get(name);
        if(!body)return route.continue();
        if(name==='mall-quality.js')body=body.replace("touch:matchMedia('(pointer:coarse)').matches","touch:false");
        if(name==='mall.js')body=body.replace('function frame(now){','function frame(now){if(window.__openingCaptureActive)return;')+`
window.__openingCaptureReady=()=>!stage.needsFrame&&doors.productImages.pending===0&&doors.productImages.applied===doors.productImages.total&&doors.panorama.ready;
window.__openingCapture=async(index,fps)=>{
  if(index===0){
    window.__openingCaptureActive=true;manual=true;paused=true;
    const shot={...hero(),motion:{startZoom:1,zoom:1,seconds:30}};
    stage.setShot(shot);await stage.prime(shot);stage.seekOpening(0);stage.cancelPreload();
  }
  const dt=1/fps;time+=dt;advanceWorld(dt);
  people.draw([caretaker.actor,layout.info?.attendant,...houseStaff.actors].filter(Boolean),time);
  robotView.draw(cleaningRobot.actor);doors.setPlayback(true);doors.update(simulation,dt,time);ledRest.update(dt,{interior:true});
  stage.render(null,0);
  return stage.renderer.domElement.toDataURL('image/png');
};`;
        await route.fulfill({status:200,contentType:'text/javascript',body});
      });
      const page=await context.newPage();
      await page.goto(origin+'/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
      await page.locator('.directory-mall[data-state="ready"]').waitFor({timeout:90000});
      const frame=page.frames().find(frame=>frame.url().includes('/atrium/index.html'));
      await frame.waitForFunction(()=>window.__openingCaptureReady(),null,{timeout:90000});
      for(let index=0;index<fps*seconds;index++){
        const image=await frame.evaluate(({index,fps})=>window.__openingCapture(index,fps),{index,fps});
        await writeFile(new URL(String(index).padStart(4,'0')+'.png',folder),Buffer.from(image.split(',')[1],'base64'));
        if(index%40===0)console.log(`${name}: ${index}/${fps*seconds} frames`);
      }
    }finally{await context.close();}
  }
}finally{await browser?.close();}

function ffmpeg(args){return new Promise((resolve,reject)=>{
  const child=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{stdio:['ignore','ignore','pipe']});let error='';
  child.stderr.on('data',data=>{error+=data;});child.on('error',reject);child.on('close',code=>code===0?resolve():reject(Error(error)));
});}
const encoder=await chromium.launch({channel:'chrome',headless:true});
try{for(const name of['mobile','desktop']){
  const width=name==='mobile'?780:1680,height=name==='mobile'?850:672,base=new URL(`opening-${revision}-${name}`,media).pathname;
  // Playback starts at t=2. The ending blends back into the opening two
  // seconds, so the loop joins adjacent moments instead of jumping.
  const filter=`[0:v]scale=${width}:${height}:flags=lanczos,split=3[a][b][c];[a]trim=start=2:end=8,setpts=PTS-STARTPTS[body];[b]trim=start=8:end=10,setpts=PTS-STARTPTS[tail];[c]trim=start=0:end=2,setpts=PTS-STARTPTS[head];[tail][head]xfade=transition=fade:duration=2:offset=0[loop];[body][loop]concat=n=2:v=1:a=0,format=yuv420p[out]`;
  await ffmpeg(['-framerate',String(fps),'-i',new URL(name+'/%04d.png',output).pathname,'-filter_complex_threads','1','-filter_complex',filter,'-map','[out]','-an','-c:v','libx264','-preset','slow','-crf','22','-threads','2','-movflags','+faststart',base+'.mp4']);
  const page=await encoder.newPage(),input=await readFile(new URL(name+'/0040.png',output));
  const poster=await page.evaluate(async({data,width,height})=>{
    const image=new Image();image.src=data;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d');context.imageSmoothingQuality='high';context.drawImage(image,0,0,width,height);
    return canvas.toDataURL('image/webp',.85);
  },{data:'data:image/png;base64,'+input.toString('base64'),width,height});
  await writeFile(base+'.webp',Buffer.from(poster.split(',')[1],'base64'));await page.close();
  console.log(JSON.stringify({profile:name,videoBytes:(await stat(base+'.mp4')).size,posterBytes:(await stat(base+'.webp')).size}));
}}finally{await encoder.close();}
