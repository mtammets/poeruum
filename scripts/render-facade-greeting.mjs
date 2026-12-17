/* global window, document, __holidayCapture */
import {chromium} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const out='output/facade-holiday-20261216',origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
await mkdir(out,{recursive:true});
const sample=process.argv.includes('--samples'),browser=await chromium.launch({channel:'chrome',headless:true});
const width=2560,height=604,fps=30,seconds=24,errors=[];
try{
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});page.on('pageerror',e=>errors.push(e.message));
  const source=await readFile('scripts/visuals/facade-holiday-greeting.mjs','utf8');
  await page.route('**/holiday-capture.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:0;background:#061b15"><canvas width="2560" height="604"></canvas></body>'}));
  await page.route('**/holiday-art.mjs',r=>r.fulfill({contentType:'text/javascript',body:source}));
  await page.goto(origin+'/holiday-capture.html');
  await page.evaluate(async()=>{const {createHolidayGreeting}=await import('/holiday-art.mjs');const canvas=document.querySelector('canvas'),art=await createHolidayGreeting(canvas);window.__holidayCapture={art,frame(t){art.frame(t);return canvas.toDataURL('image/png').split(',')[1];}};});
  for(const time of[0,2,4,8,14,21,23.9]){
    const data=await page.evaluate(t=>__holidayCapture.frame(t),time);await writeFile(`${out}/greeting-${time}.png`,Buffer.from(data,'base64'));
  }
  if(!sample){
    const encoder=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-vcodec','png','-i','pipe:0','-an','-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-profile:v','high','-level','4.1','-movflags','+faststart',`${out}/holiday-greeting-master.mp4`],{stdio:['pipe','inherit','inherit']});
    const finished=once(encoder,'close');
    try{
      for(let i=0;i<seconds*fps;i++){
        const data=await page.evaluate(t=>__holidayCapture.frame(t),i/fps);
        if(!encoder.stdin.write(Buffer.from(data,'base64')))await once(encoder.stdin,'drain');
        if(i%90===0)console.log(JSON.stringify({rendered:i,total:seconds*fps,seconds:i/fps}));
      }
    }finally{encoder.stdin.end();}
    const [code]=await finished;if(code!==0)throw Error('Greeting video encoding failed');
  }
  if(errors.length)throw Error(errors.join('\n'));
  await writeFile(`${out}/artwork.json`,JSON.stringify({title:'Häid pühi!',subtitle:'Rõõmu igasse hetke.',width,height,fps,seconds,sample,errors},null,2));
}finally{await browser.close();}
console.log(JSON.stringify({done:true,sample,out}));
