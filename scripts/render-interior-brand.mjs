/* global window, document, FontFace */
import {chromium} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {makeBuildingLayout} from '../public/kaubamaja3d/atrium/mall-building.js';
import {buildUpperLevel} from '../public/kaubamaja3d/atrium/mall-upper-level.js';
import {interiorPanoramaLayout} from '../public/kaubamaja3d/atrium/interior-panorama-layout.js';
import {INTERIOR_PANORAMA_MEDIA as media} from '../public/kaubamaja3d/atrium/interior-panorama-media.js';
import {TOTEM_BRAND,TOTEM_LOGO_PATHS} from '../public/kaubamaja3d/atrium/totem-campaign.js';

const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
const out='output/interior-brand',assets='public/kaubamaja3d/atrium/media';
await mkdir(out,{recursive:true});await mkdir(assets,{recursive:true});
const source=await readFile('scripts/visuals/interior-brand.mjs','utf8');
const stories=await readFile('scripts/visuals/interior-stories.mjs','utf8');
const shops=await readFile('scripts/visuals/interior-shops-3d.mjs','utf8');
const storyLayout=await readFile('scripts/visuals/interior-story-layout.mjs','utf8');
const plan=JSON.parse(await readFile('public/kaubamaja3d/atrium/building-plan.json'));
const layout=interiorPanoramaLayout(buildUpperLevel(makeBuildingLayout(plan,[]),{box(){},glassPanel(){}}));
const composition={perimeter:layout.length,segments:layout.edges.map(e=>({offset:e.offset,length:e.length,axis:e.wall.axis,line:e.wall.line,direction:e.direction})),brand:TOTEM_BRAND,paths:TOTEM_LOGO_PATHS};
const samples=process.argv.includes('--samples'),fps=30;
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const page=await browser.newPage({viewport:{width:media.atlasWidth,height:media.atlasHeight},deviceScaleFactor:1});
  await page.route('**/brand-capture.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas>'}));
  await page.route('**/brand-capture-artwork.mjs',r=>r.fulfill({contentType:'text/javascript',body:source}));
  await page.route('**/interior-stories.mjs',r=>r.fulfill({contentType:'text/javascript',body:stories}));
  await page.route('**/interior-shops-3d.mjs',r=>r.fulfill({contentType:'text/javascript',body:shops}));
  await page.route('**/interior-story-layout.mjs',r=>r.fulfill({contentType:'text/javascript',body:storyLayout}));
  await page.goto(origin+'/brand-capture.html');
  await page.evaluate(async({composition,media})=>{
    const font=new FontFace('Archivo','url(/kaubamaja3d/fonts/archivo-latin.woff2)',{weight:'100 900'});await font.load();document.fonts.add(font);
    const {createInteriorBrand}=await import('/brand-capture-artwork.mjs');
    const canvas=document.querySelector('canvas');canvas.width=media.width;canvas.height=media.height;
    const art=createInteriorBrand(canvas,composition),atlas=document.createElement('canvas');atlas.width=media.atlasWidth;atlas.height=media.atlasHeight;const ctx=atlas.getContext('2d');
    window.__brand={frame(time,kind='atlas'){
      art.frame(time,{poster:kind==='poster'});
      if(kind==='strip')return canvas.toDataURL('image/png').split(',')[1];
      if(kind==='front'){
        const zone=composition.segments.find(s=>s.axis==='x'&&s.line===10.6),crop=document.createElement('canvas');
        crop.width=Math.round(zone.length*media.width/composition.perimeter);crop.height=media.height;
        crop.getContext('2d').drawImage(canvas,zone.offset*media.width/composition.perimeter,0,crop.width,media.height,0,0,crop.width,media.height);
        return crop.toDataURL('image/png').split(',')[1];
      }
      const {gutter:g,tileWidth:w,height:h}=media;
      for(let tile=0;tile<media.tiles;tile++){
        const x=(tile%media.columns)*(w+g*2),y=Math.floor(tile/media.columns)*(h+g*2),s=tile*w;
        ctx.drawImage(canvas,s,0,w,h,x+g,y+g,w,h);
        ctx.drawImage(canvas,(s+media.width-g)%media.width,0,g,h,x,y+g,g,h);
        ctx.drawImage(canvas,(s+w)%media.width,0,g,h,x+w+g,y+g,g,h);
        ctx.drawImage(atlas,x,y+g,w+g*2,1,x,y,w+g*2,g);ctx.drawImage(atlas,x,y+g+h-1,w+g*2,1,x,y+g+h,w+g*2,g);
      }
      return atlas.toDataURL('image/png').split(',')[1];
    }};
  },{composition,media});
  if(samples){
    for(const time of[3,14,21,25.5,27,29,31,33,36,39.8,42.6,44,47,51,58,66]){
      for(const kind of['front','strip'])await writeFile(`${out}/${kind}-${time}.png`,Buffer.from(await page.evaluate(({time,kind})=>window.__brand.frame(time,kind),{time,kind}),'base64'));
    }
    await writeFile(`${assets}/${media.version}.png`,Buffer.from(await page.evaluate(()=>window.__brand.frame(0,'poster')),'base64'));
  }else{
    const encoder=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-vcodec','png','-i','pipe:0','-an','-c:v','libx264','-preset','slow','-crf','20','-pix_fmt','yuv420p','-profile:v','high','-level','4.0','-movflags','+faststart',`${assets}/${media.version}.mp4`],{stdio:['pipe','inherit','inherit']});
    const finished=once(encoder,'close');
    try{
      for(let i=0;i<fps*media.seconds;i++){
        const bytes=Buffer.from(await page.evaluate(t=>window.__brand.frame(t),i/fps),'base64');
        if(!encoder.stdin.write(bytes))await once(encoder.stdin,'drain');
        if(i%180===0)console.log(JSON.stringify({frame:i,total:fps*media.seconds}));
      }
    }finally{encoder.stdin.end();}
    if((await finished)[0]!==0)throw Error('Brand film encoding failed');
    await writeFile(`${assets}/${media.version}.png`,Buffer.from(await page.evaluate(()=>window.__brand.frame(0,'poster')),'base64'));
  }
}finally{await browser.close();}
