/* global window */
import {chromium,devices} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname)&&!new URL(origin).hostname.endsWith('.localhost'))throw Error('Use a local development server');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  for(const mobile of[false,true]){
    const context=await browser.newContext({...(mobile?devices['iPhone 13']:{viewport:{width:1680,height:1050}}),deviceScaleFactor:1,serviceWorkers:'block'});
    try{
      await blockPreviewTelemetry(context);
      await context.route('**/api/mall/live',route=>route.fulfill({json:{version:1,state:'live',hall:0,stores:[],updatedAt:new Date().toISOString()}}));
      await context.route('**/kaubamaja3d/atrium/mall.js',async route=>{
        const response=await route.fetch();
        await route.fulfill({response,body:await response.text()+`
window.__captureOpening=async()=>{
  manual=true;paused=true;people.draw([],0);
  stage.setShot(hero());await stage.prime(hero());stage.render(null,0);
  return stage.renderer.domElement.toDataURL('image/webp',.9);
};`});
      });
      const page=await context.newPage();
      await page.goto(origin+'/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
      await page.locator('.directory-mall[data-state="ready"]').waitFor({timeout:60000});
      const frame=page.frames().find(frame=>frame.url().includes('/atrium/index.html'));
      await frame.waitForFunction(()=>window.__atrium.productImages.pending===0&&window.__atrium.productImages.applied===window.__atrium.productImages.total,{},{timeout:65000});
      const image=await frame.evaluate(()=>window.__captureOpening());
      const path=new URL(`../public/kaubamaja3d/atrium/media/opening-${mobile?'mobile':'desktop'}.webp`,import.meta.url);
      const data=Buffer.from(image.split(',')[1],'base64');await writeFile(path,data);
      console.log(JSON.stringify({poster:mobile?'mobile':'desktop',bytes:data.length}));
    }finally{await context.close();}
  }
}finally{await browser.close();}
