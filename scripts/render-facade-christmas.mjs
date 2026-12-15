/* global window, document */
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
const out='output/facade-christmas',assets='public/kaubamaja3d/atrium/media';
await mkdir(out,{recursive:true});await mkdir(assets,{recursive:true});
const sample=process.argv.includes('--samples'),width=1920,height=270,fps=30,seconds=52;
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
 await page.route('**/facade-capture.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:0;background:transparent"><canvas></canvas></body>'}));
 await page.goto(origin+'/facade-capture.html');
 await page.evaluate(async({width,height})=>{
  const {createChristmasVitrine}=await import('/src/themes/christmas/christmasVitrine.ts');
  const canvas=document.querySelector('canvas'),world=createChristmasVitrine(canvas,{facadeExport:true});world.resize(width,height);
  const output=document.createElement('canvas');output.width=width;output.height=height*2;
  const context=output.getContext('2d',{willReadFrequently:true});
  window.__facadeCapture={world,canvas,output,frame(time,packed){
   world.render(time+2.6,{x:0,y:0},true);
   context.clearRect(0,0,width,height*2);context.drawImage(canvas,0,0,width,height);
   if(packed){
    const color=context.getImageData(0,0,width,height),mask=context.createImageData(width,height);
    for(let i=0;i<color.data.length;i+=4){const a=color.data[i+3];mask.data[i]=mask.data[i+1]=mask.data[i+2]=a;mask.data[i+3]=255;color.data[i+3]=255;}
    context.putImageData(color,0,0);context.putImageData(mask,0,height);
   }
   return output.toDataURL('image/png').split(',')[1];
  }};
 },{width,height});
 if(sample){
  for(const time of [1.4,6,14,30,42,50]){
   const data=await page.evaluate(t=>window.__facadeCapture.frame(t,false),time);
   await writeFile(`${out}/sample-${time}.png`,Buffer.from(data,'base64'));
  }
 }else{
  const args=['-y','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-vcodec','png','-i','pipe:0','-an','-c:v','libx264','-preset','slow','-crf','20','-pix_fmt','yuv420p','-profile:v','high','-level','4.0','-movflags','+faststart',`${out}/christmas-packed-master.mp4`];
  const encoder=spawn('ffmpeg',args,{stdio:['pipe','inherit','inherit']});
  const finished=once(encoder,'close');
  for(let i=0;i<fps*seconds;i++){
   const data=await page.evaluate(t=>window.__facadeCapture.frame(t,true),i/fps);
   if(!encoder.stdin.write(Buffer.from(data,'base64')))await once(encoder.stdin,'drain');
   if(i%150===0)console.log(JSON.stringify({frame:i,total:fps*seconds}));
  }
  encoder.stdin.end();const [code]=await finished;if(code!==0)throw Error('Video encoding failed');
  // Blend the seam once offline; both colour and alpha receive the same blend.
  const process=spawn('ffmpeg',['-y','-loglevel','error','-i',`${out}/christmas-packed-master.mp4`,'-filter_complex','[0:v]split[a][b];[a]trim=start=0.6,setpts=PTS-STARTPTS[body];[b]trim=end=0.6,setpts=PTS-STARTPTS[head];[body][head]xfade=transition=fade:duration=0.6:offset=50.8,scale=1280:360,format=yuv420p[v]','-map','[v]','-an','-c:v','libx264','-preset','slow','-crf','26','-profile:v','high','-level','3.1','-movflags','+faststart',`${assets}/christmas-facade-v1.mp4`],{stdio:'inherit'});
  if((await once(process,'close'))[0]!==0)throw Error('Loop encoding failed');
  const poster=await page.evaluate(()=>window.__facadeCapture.frame(1.4,true));await writeFile(`${out}/poster-packed.png`,Buffer.from(poster,'base64'));
  await writeFile(`${assets}/christmas-facade-v1.png`,Buffer.from(poster,'base64'));
 }
}finally{await browser.close();}
