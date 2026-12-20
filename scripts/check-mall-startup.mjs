/* global window, document, getComputedStyle, Image */
import assert from 'node:assert/strict';
import {chromium,webkit,devices} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname)&&!new URL(origin).hostname.endsWith('.localhost'))throw Error('Use a local development server');
const output='output/mall-startup';await mkdir(output,{recursive:true});
const results=[];
for(const mobile of[false,true]){
  const browser=await(mobile?webkit:chromium).launch({...(mobile?{}:{channel:'chrome'}),headless:true});
  const context=await browser.newContext({...(mobile?devices['iPhone 13']:{viewport:{width:1680,height:1050}}),serviceWorkers:'block'});
  const report={profile:mobile?'phone':'desktop',errors:[],requests:[]};
  try{
    await blockPreviewTelemetry(context);
    await context.route('**/api/mall/live',route=>route.fulfill({json:{version:1,state:'live',hall:0,stores:[],updatedAt:new Date().toISOString()}}));
    await context.route('**/rest/v1/rpc/storefront_seo_catalog',async route=>{
      const response=await route.fetch();await new Promise(resolve=>setTimeout(resolve,3000));await route.fulfill({response});
    });
    await context.route(/\/storage\/v1\/object\/public\/product-images\//,async route=>{
      if(route.request().frame().parentFrame())await new Promise(resolve=>setTimeout(resolve,2000));
      await route.continue().catch(()=>{});
    });
    await context.route('**/kaubamaja3d/atrium/mall.js',async route=>{
      const response=await route.fetch();
      const source=(await response.text()).replace('rebuilding=true;','rebuilding=true;(window.__startupBuilds??=[]).push({shops:data.stores.length,time:performance.now()});');
      await route.fulfill({response,body:source+`\nObject.defineProperty(window,'__startupFrameReady',{get:()=>!stage.needsFrame});`});
    });
    const page=await context.newPage();page.on('pageerror',error=>report.errors.push(error.message));
    page.on('request',request=>report.requests.push(request.url()));
    await page.goto(origin+'/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>{
      const img=document.querySelector('.directory-mall__poster img');return img?.complete&&img.naturalWidth>0;
    });
    report.poster=await page.locator('.directory-mall').evaluate(element=>({
      state:element.dataset.state,opacity:getComputedStyle(element.querySelector('.directory-mall__poster')).opacity,
      width:element.querySelector('img').naturalWidth,source:element.querySelector('img').currentSrc,
    }));
    assert.equal(report.poster.state,'loading');assert.equal(report.poster.opacity,'1');
    assert.ok(report.poster.source.endsWith(`opening-${mobile?'mobile':'desktop'}.webp`));
    await page.screenshot({path:`${output}/${report.profile}-poster.png`});
    await page.locator('.directory-mall[data-state="ready"]').waitFor({timeout:60000});
    const frame=page.frames().find(frame=>frame.url().includes('/atrium/index.html'));
    report.initial=await frame.evaluate(()=>({state:window.__atrium.state,images:window.__atrium.productImages,builds:window.__startupBuilds}));
    assert.equal(report.initial.builds.length,1);assert.ok(report.initial.builds[0].shops>0);
    assert.ok(report.initial.images.pending>0,'The mall should open while slow photos are still downloading');
    await page.locator('.directory-mall').press('Space');
    await frame.waitForFunction(()=>window.__atrium.state.paused);
    await frame.waitForFunction(()=>{
      const images=window.__atrium.productImages;
      return images.pending===0&&images.applied===images.total&&window.__startupFrameReady;
    },{},{timeout:65000});
    report.finished=await frame.evaluate(()=>({state:window.__atrium.state,images:window.__atrium.productImages,panorama:window.__atrium.panorama,builds:window.__startupBuilds}));
    assert.equal(report.finished.images.failed,0);assert.equal(report.finished.builds.length,1);
    assert.ok(report.finished.state.renderedFrames>report.initial.state.renderedFrames);
    assert.equal(report.finished.panorama.ready,true);
    const artwork=report.requests.filter(url=>/poeruum-interior-v\d+\/.*\.webp$/.test(url));
    assert.equal(artwork.length,6);assert.ok(artwork.every(url=>url.includes('-small.webp')===mobile));
    assert.ok(!report.requests.some(url=>/poeruum-interior-v\d+\/.*\.png$/.test(url)));
    await page.screenshot({path:`${output}/${report.profile}-finished.png`});
    await page.locator('.store-directory__product-media').first().scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('.store-directory__product-media img')?.naturalWidth>0);
    await page.locator('.store-directory__cover').first().scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('.store-directory__cover')?.naturalWidth>0);
    if(!mobile){
      report.maskPixels=await page.evaluate(async()=>{
        const pixels=async url=>{
          const image=new Image();image.src=url;await image.decode();
          const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
          const context=canvas.getContext('2d');context.drawImage(image,0,0);
          return context.getImageData(0,0,canvas.width,canvas.height).data;
        };
        const results={};
        for(const name of['detail','labels','logo']){
          const base='/kaubamaja3d/atrium/media/poeruum-interior-v7/'+name;
          const [original,optimized]=await Promise.all([pixels(base+'.png'),pixels(base+'.webp')]);
          let differences=0,alphaMax=0,opaqueMax=0,visibleMax=0;
          for(let i=0;i<original.length;i++){
            if(original[i]!==optimized[i])differences++;
            if(i%4===3)alphaMax=Math.max(alphaMax,Math.abs(original[i]-optimized[i]));
            else{
              const alpha=i-i%4+3;
              visibleMax=Math.max(visibleMax,Math.abs(original[i]*original[alpha]/255-optimized[i]*optimized[alpha]/255));
              if(original[alpha]===255&&optimized[alpha]===255)opaqueMax=Math.max(opaqueMax,Math.abs(original[i]-optimized[i]));
            }
          }
          results[name]={bytes:original.length,differences,alphaMax,opaqueMax,visibleMax};
        }
        return results;
      });
      // The lossless files have identical decoded RGBA values. Browser PNG
      // and WebP decoders round unpremultiplied translucent edge colors
      // differently; check opacity and opaque data exactly, visible edges
      // within two 8-bit levels (the observed difference is below 1.3).
      for(const mask of Object.values(report.maskPixels)){
        assert.equal(mask.alphaMax,0);assert.equal(mask.opaqueMax,0);assert.ok(mask.visibleMax<=2);
      }
    }
    assert.deepEqual(report.errors,[]);
    console.log(JSON.stringify({profile:report.profile,poster:report.poster,initialImages:report.initial.images,finishedImages:report.finished.images,builds:report.finished.builds,maskPixels:report.maskPixels}));
    results.push(report);
  }finally{await context.close();await browser.close();}
}
await writeFile(output+'/results.json',JSON.stringify(results,null,2));
