/* global document, window, FontFace, Path2D */
import {chromium} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {makeBuildingLayout} from '../public/kaubamaja3d/atrium/mall-building.js';
import {buildUpperLevel} from '../public/kaubamaja3d/atrium/mall-upper-level.js';
import {interiorPanoramaLayout} from '../public/kaubamaja3d/atrium/interior-panorama-layout.js';
import {interiorShowZones,INTERIOR_SHOW_VERSION} from '../public/kaubamaja3d/atrium/interior-show-program.js';
import {renderInteriorBrandAssets} from './render-interior-brand-assets.mjs';
import {optimizeMallArtwork} from './optimize-mall-artwork.mjs';
import {TOTEM_BRAND,TOTEM_LOGO_PATHS} from '../public/kaubamaja3d/atrium/totem-campaign.js';

if(process.argv.includes('--branding-only'))await renderInteriorBrandAssets();
else{
const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
const output=`output/${INTERIOR_SHOW_VERSION}`,assets=`public/kaubamaja3d/atrium/media/${INTERIOR_SHOW_VERSION}`;
await mkdir(output,{recursive:true});await mkdir(assets,{recursive:true});
const plan=JSON.parse(await readFile('public/kaubamaja3d/atrium/building-plan.json'));
const layout=interiorPanoramaLayout(buildUpperLevel(makeBuildingLayout(plan,[]),{box(){},glassPanel(){}}));
const composition={zones:interiorShowZones(layout),perimeter:layout.length};
const sizes={width:12288,height:288,tiles:16,columns:4,rows:4,gutter:8,tileWidth:768,atlasWidth:3136,atlasHeight:1216};
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1600,height:900}});
 const source=await readFile('scripts/visuals/interior-show-scenes.mjs','utf8');
 await page.route('**/show-capture.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.route('**/show-scenes.mjs',r=>r.fulfill({contentType:'text/javascript',body:source}));
 await page.goto(origin+'/show-capture.html');
 await page.evaluate(async({composition,sizes,brand,paths})=>{
  const font=new FontFace('Archivo','url(/kaubamaja3d/fonts/archivo-latin.woff2)',{weight:'100 900'});await font.load();document.fonts.add(font);
  const {createShowScenes}=await import('/show-scenes.mjs');
  const canvases={};for(const kind of['rooms','detail','city','invitation']){const c=document.createElement('canvas');c.width=sizes.width;c.height=sizes.height;canvases[kind]=c;}
  const scenes=createShowScenes();
  window.__showArt={renderZone(index){
   const z=composition.zones[index],x=Math.round(z.offset/composition.perimeter*sizes.width),right=Math.round((z.offset+z.length)/composition.perimeter*sizes.width),width=right-x;
   const room=scenes.renderRoom(z.aspect,index%3,width,sizes.height);
   canvases.rooms.getContext('2d').drawImage(room.color,x,0,width,sizes.height);canvases.detail.getContext('2d').drawImage(room.detail,x,0,width,sizes.height);
   const invitation=scenes.renderRoom(z.aspect,3,width,sizes.height);canvases.invitation.getContext('2d').drawImage(invitation.color,x,0,width,sizes.height);
   return{index,x,width,aspect:z.aspect};
  },finish(){
   scenes.dispose();
   const c=canvases.city.getContext('2d'),W=sizes.width,H=sizes.height;
   let seed=9767;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
   const sky=c.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#10232d');sky.addColorStop(.58,'#53666a');sky.addColorStop(1,'#213d3c');c.fillStyle=sky;c.fillRect(0,0,W,H);
   const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
   for(let layer=0;layer<3;layer++){
    let x=-30;while(x<W){
     const w=24+rnd()*72,h=H*(.15+rnd()*(layer===0?.34:.53)),bottom=H*(.72+layer*.095),top=bottom-h;
     const face=['#39545a','#2c4449','#20373b'][layer],side=['#30494e','#21383e','#142a30'][layer];
     rect(x,top,w,h,face);rect(x+w*.8,top,w*.2,h,side);
     const shape=rnd();if(shape>.73){c.beginPath();c.moveTo(x,top);c.lineTo(x+w*.5,top-H*.10);c.lineTo(x+w,top);c.fillStyle=face;c.fill();}
     else if(shape>.5){rect(x+w*.2,top-H*.07,w*.6,H*.07,face);rect(x+w*.35,top-H*.11,w*.3,H*.05,face);}
     else if(shape<.12){c.fillStyle=face;c.beginPath();c.ellipse(x+w*.4,top,w*.4,H*.06,0,Math.PI,0);c.fill();}
     if(shape>.86)rect(x+w*.49,top-H*.19,1,H*.19,'#637c79');
     const columns=Math.max(2,Math.floor(w/9)),rows=Math.floor(h/10);
     for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
      const on=rnd()>.28;rect(x+4+col*(w*.76/columns),top+7+row*9,3.8,4.7,on?(rnd()>.5?'#b9bca1':'#d6b985'):'#294449');
     }
     if(layer===2&&shape>.3){rect(x+2,top+1,w*.76,1.4,'#c7af7e');rect(x+2,top+1,1.1,h-2,'#80928b');}
     x+=w+4+rnd()*14;
    }
   }
   // A waterfront, restrained warm reflections and a continuous promenade.
   const reflection=document.createElement('canvas');reflection.width=W;reflection.height=H;reflection.getContext('2d').drawImage(canvases.city,0,0);
   c.save();c.globalAlpha=.35;c.translate(0,H*1.90);c.scale(1,-.20);c.drawImage(reflection,0,0,W,H);c.restore();
   rect(0,H*.93,W,H*.07,'#142d30');
   for(let i=0;i<320;i++){const x=rnd()*W,y=H*(.935+rnd()*.06);rect(x,y,3+rnd()*18,.6,'#68897d');}
   const labels=document.createElement('canvas');labels.width=2048;labels.height=1024;const a=labels.getContext('2d');
   const words=['SINU POOD','VÕIKS OLLA SIIN','RUUM ON SINU','AVA OMA','POERUUM.EE'];
   const metrics=[];a.fillStyle=brand.paper;a.textAlign='left';a.textBaseline='alphabetic';
   for(let i=0;i<words.length;i++){
    a.font='800 180px Archivo';const m=a.measureText(words[i]),w=m.actualBoundingBoxLeft+m.actualBoundingBoxRight,h=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
    const scale=Math.min(1960/w,154/h),x=40+m.actualBoundingBoxLeft*scale,y=i*184+12+m.actualBoundingBoxAscent*scale;
    a.save();a.translate(x,y);a.scale(scale,scale);a.fillText(words[i],0,0);a.restore();metrics.push({x:40,y:i*184+12,width:w*scale,height:h*scale,aspect:w/h});
   }
   const logo=document.createElement('canvas');logo.width=logo.height=512;const l=logo.getContext('2d');l.scale(12.8,12.8);l.fillStyle=brand.green;l.beginPath();l.roundRect(1,1,38,38,11);l.fill();l.strokeStyle=brand.yellow;l.lineWidth=3;l.lineCap=l.lineJoin='round';for(const path of paths)l.stroke(new Path2D(path));
   canvases.labels=labels;canvases.logo=logo;
   return{...sizes,composition,labels:metrics};
  },image(kind,flat=false){
   const source=canvases[kind];if(flat||kind==='labels'||kind==='logo')return source.toDataURL('image/png').split(',')[1];
   const result=document.createElement('canvas');result.width=sizes.atlasWidth;result.height=sizes.atlasHeight;const c=result.getContext('2d'),{tileWidth:w,height:h,gutter:g}=sizes;
   for(let tile=0;tile<sizes.tiles;tile++){
    const x=tile%sizes.columns*(w+g*2),y=Math.floor(tile/sizes.columns)*(h+g*2),s=tile*w;
    c.drawImage(source,s,0,w,h,x+g,y+g,w,h);
    c.drawImage(source,(s+sizes.width-g)%sizes.width,0,g,h,x,y+g,g,h);c.drawImage(source,(s+w)%sizes.width,0,g,h,x+w+g,y+g,g,h);
    c.drawImage(result,x,y+g,w+g*2,1,x,y,w+g*2,g);c.drawImage(result,x,y+g+h-1,w+g*2,1,x,y+g+h,w+g*2,g);
   }
   return result.toDataURL('image/png').split(',')[1];
  }};
 },{composition,sizes,brand:TOTEM_BRAND,paths:TOTEM_LOGO_PATHS});
 for(let i=0;i<composition.zones.length;i++)console.log(JSON.stringify(await page.evaluate(i=>window.__showArt.renderZone(i),i)));
 const metadata=await page.evaluate(()=>window.__showArt.finish());
 for(const kind of['rooms','detail','city','invitation','labels','logo']){
  await writeFile(`${assets}/${kind}.png`,Buffer.from(await page.evaluate(kind=>window.__showArt.image(kind),kind),'base64'));
  if(kind==='rooms'||kind==='city')await writeFile(`${output}/${kind}-strip.png`,Buffer.from(await page.evaluate(kind=>window.__showArt.image(kind,true),kind),'base64'));
 }
 await writeFile(`${assets}/layout.json`,JSON.stringify(metadata,null,2));
 console.log(JSON.stringify({assets,done:true}));
}finally{await browser.close();}

await renderInteriorBrandAssets();
}
await optimizeMallArtwork();
