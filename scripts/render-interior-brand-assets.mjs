/* global window, document */
import {chromium} from '@playwright/test';
import {readFile,mkdir,writeFile,copyFile} from 'node:fs/promises';
import {INTERIOR_SHOW_VERSION} from '../public/kaubamaja3d/atrium/interior-show-program.js';

export async function renderInteriorBrandAssets({reuseArchitecture=false}={}){
 const root='public/kaubamaja3d/atrium/media',target=`${root}/${INTERIOR_SHOW_VERSION}`;
 await mkdir(target,{recursive:true});
 if(reuseArchitecture)for(const name of['rooms.png','detail.png','city.png','invitation.png','layout.json'])await copyFile(`${root}/poeruum-interior-v5/${name}`,`${target}/${name}`);
 const metadata=JSON.parse(await readFile(`${target}/layout.json`)),browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage();await page.route('**/brand-capture.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
  await page.goto((process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177')+'/brand-capture.html');
  const layout=await page.evaluate(async()=>{
   const {ensurePoeruumFont,createPoeruumLogoMask,drawPoeruumWordmark,POERUUM_BRAND}=await import('/kaubamaja3d/atrium/poeruum-brand.js');await ensurePoeruumFont();
   const labels=document.createElement('canvas');labels.width=labels.height=2048;const c=labels.getContext('2d'),metrics=[];
   const words=['SINU POOD','VÕIKS OLLA SIIN','RUUM','ON SINU','AVA OMA','POERUUM.EE'];
   c.fillStyle=POERUUM_BRAND.ink;c.textBaseline='alphabetic';c.textAlign='left';
   words.forEach((text,i)=>{
    c.font='800 250px "Poeruum Manrope"';const m=c.measureText(text),w=m.actualBoundingBoxLeft+m.actualBoundingBoxRight,h=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent,scale=Math.min(1960/w,208/h);
    c.save();c.translate(40+m.actualBoundingBoxLeft*scale,i*272+20+m.actualBoundingBoxAscent*scale);c.scale(scale,scale);c.fillText(text,0,0);c.restore();metrics.push({text,x:40,y:i*272+20,width:w*scale,height:h*scale,aspect:w/h});
   });
   metrics.push({text:'Poeruum',...drawPoeruumWordmark(c,270,40,6*272+220)});
   window.__brandArt={labels,logo:createPoeruumLogoMask()};
   return{labels:metrics,labelSize:[2048,2048],font:'Manrope',brand:POERUUM_BRAND,logoEncoding:'stroke-progress-background'};
  });
  for(const name of['labels','logo'])await writeFile(`${target}/${name}.png`,Buffer.from(await page.evaluate(name=>window.__brandArt[name].toDataURL('image/png').split(',')[1],name),'base64'));
  await writeFile(`${target}/layout.json`,JSON.stringify({...metadata,...layout},null,2));
 }finally{await browser.close();}
 console.log(JSON.stringify({artwork:INTERIOR_SHOW_VERSION,font:'Manrope',officialLogo:true}));
}
