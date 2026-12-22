/* global window, document, parent, MutationObserver */
import assert from 'node:assert/strict';
import {chromium,webkit,devices} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

const origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname)&&!new URL(origin).hostname.endsWith('.localhost'))throw Error('Use a local development server');
const output='output/mall-loading-implementation';await mkdir(output,{recursive:true});
const building=JSON.parse(await readFile('public/kaubamaja3d/atrium/building-plan.json','utf8'));
const reports=[];
for(const profile of (process.env.MALL_UI_PROFILES||'desktop,phone,reduced-motion,save-data,retry').split(',')){
  const mobile=profile==='phone',manual=['reduced-motion','save-data'].includes(profile);
  const browser=await(mobile?webkit:chromium).launch({...(mobile?{}:{channel:'chrome'}),headless:true});
  const context=await browser.newContext({...(mobile?devices['iPhone 13']:{viewport:{width:1440,height:1000}}),
    reducedMotion:profile==='reduced-motion'?'reduce':'no-preference',serviceWorkers:'block'});
  const report={profile,errors:[],requests:[]};let fail=profile==='retry';
  try{
    await blockPreviewTelemetry(context);
    await context.route('**/api/mall/live',route=>route.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
    await context.route('**/api/mall/building',route=>route.fulfill({json:building}));
    if(profile==='retry')await context.route('**/kaubamaja3d/atrium/mall.js',route=>fail?route.abort('failed'):route.continue());
    if(profile==='save-data')await context.addInitScript(()=>Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true}}));
    if(mobile)await context.addInitScript(()=>Object.defineProperty(document,'fullscreenEnabled',{configurable:true,get:()=>false}));
    await context.addInitScript(()=>{
      if(parent!==window)return;
      window.__mallLoadingEvents=[];
      let previous='';
      new MutationObserver(()=>{
        const el=document.querySelector('.directory-mall');if(!el)return;
        const state=[el.dataset.state,el.dataset.revealed,el.dataset.paused].join(':');
        if(state!==previous){previous=state;window.__mallLoadingEvents.push({ms:Math.round(performance.now()),state});}
      }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-state','data-revealed','data-paused']});
    });
    const page=await context.newPage();page.setDefaultTimeout(15000);
    page.on('pageerror',error=>report.errors.push(error.message));
    page.on('request',request=>report.requests.push(new URL(request.url()).pathname));
    await page.goto(origin+'/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
    const mall=page.locator('.directory-mall');
    const controls=mall.locator('.directory-mall__controls');
    const wakeControls=async()=>{
      if(!mobile)await mall.hover({position:{x:30,y:30}});
      else if(await mall.getAttribute('data-controls-hidden')==='true')await mall.tap({position:{x:30,y:30}});
      await controls.waitFor({state:'visible'});
    };
    await page.waitForFunction(()=>{const img=document.querySelector('.directory-mall__poster img');return img?.complete&&img.naturalWidth>0;});
    if(manual){
      await page.locator('.directory-mall[data-state=idle]').waitFor();
      assert.equal(await mall.locator('iframe').count(),0);
      assert.equal(await mall.getAttribute('aria-busy'),'false');
      assert(!report.requests.some(path=>path.startsWith('/api/mall/')||path.endsWith('/atrium/index.html')));
      await mall.screenshot({path:`${output}/${profile}-idle.png`});
      await page.getByRole('button',{name:'Käivita kaubamaja vaade'}).click();
    }
    if(fail){
      await mall.locator('.directory-mall__error').waitFor();
      assert.equal(await mall.getAttribute('aria-busy'),'false');
      await mall.screenshot({path:`${output}/retry-error.png`});
      fail=false;await page.getByRole('button',{name:'Proovi uuesti'}).click();
    }else{
      await mall.locator('.directory-mall__loading[data-visible=true]').waitFor();
      assert.equal(await mall.getAttribute('aria-busy'),'true');
      await mall.screenshot({path:`${output}/${profile}-loading.png`});
    }
    await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:60000});
    const frame=page.frames().find(frame=>frame.url().includes('/atrium/index.html'));
    if(profile==='desktop'){
      // Playback continues through the matched-camera fade; controls work early.
      await frame.waitForFunction(()=>!window.__atrium.state.paused);
      await mall.hover();
      assert.equal(await mall.locator('.directory-mall__controls').isVisible(),true);
      await mall.screenshot({path:`${output}/desktop-reveal.png`});
    }
    await page.locator('.directory-mall[data-revealed=true]').waitFor();
    await frame.waitForFunction(()=>!window.__atrium.state.paused);
    assert.equal(await mall.getAttribute('aria-busy'),'false');
    assert.equal(await mall.locator('.directory-mall__loading').getAttribute('aria-hidden'),'true');
    assert.equal(await mall.locator('.directory-mall__opening video').getAttribute('src'),null,'Release the decoder after the transition');
    await wakeControls();
    assert.equal(await mall.locator('.directory-mall__pause').isVisible(),true);
    await mall.screenshot({path:`${output}/${profile}-ready.png`});
    const sound=mall.locator('.directory-mall__sound'),pause=mall.locator('.directory-mall__pause');
    if(profile==='desktop'||mobile){
      const bounds=await pause.boundingBox();
      await controls.waitFor({state:'hidden'});
      await mall.screenshot({path:`${output}/${profile}-idle-controls.png`});
      if(mobile)await page.touchscreen.tap(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
      else await mall.hover({position:{x:30,y:30}});
      await controls.waitFor({state:'visible'});
      assert.equal(await frame.evaluate(()=>window.__atrium.state.paused),false,'The first tap on hidden controls must only reveal them');
      assert.equal(await mall.getAttribute('data-sound'),'off','Waking the controls must not enable sound');
    }
    await page.waitForFunction(()=>!document.querySelector('.directory-mall__sound').disabled);
    const bounds=await sound.boundingBox();assert(bounds.width<=48&&bounds.height<=48,'Only the speaker button controls sound');
    assert(!report.requests.some(path=>path.startsWith('/audio/kaubamaja/')),'Silent until a deliberate sound gesture');
    if(profile==='desktop'||mobile)await mall.evaluate(element=>{
      const trace={texts:[],statuses:[],reveals:[],watchHidden:false};
      window.__mallMusicUi=trace;
      const observer=new MutationObserver(records=>{
        const text=element.querySelector('.directory-mall__controls').textContent.trim();
        if(text&&!trace.texts.includes(text))trace.texts.push(text);
        const status=element.querySelector('.directory-mall__sound').dataset.status;
        if(trace.statuses.at(-1)!==status)trace.statuses.push(status);
        if(trace.watchHidden&&records.some(record=>record.target===element&&record.attributeName==='data-controls-hidden')&&element.dataset.controlsHidden!=='true')trace.reveals.push(status);
      });
      observer.observe(element,{subtree:true,childList:true,attributes:true,attributeFilter:['data-controls-hidden','data-status']});
      window.__mallMusicUiObserver=observer;
    });
    await sound.click();
    await page.waitForFunction(()=>!document.querySelector('.directory-mall > audio').paused);
    if(profile==='desktop'||mobile){
      await page.waitForFunction(()=>document.querySelector('.directory-mall__sound').dataset.status==='playing');
      await controls.waitFor({state:'hidden'});
      await page.evaluate(()=>{window.__mallMusicUi.watchHidden=true;});
      for(let change=0;change<2;change++){
        const source=await mall.locator('audio').evaluate(audio=>{const before=audio.currentSrc;audio.currentTime=audio.duration-.2;return before;});
        await page.waitForFunction(previous=>{
          const audio=document.querySelector('.directory-mall > audio');
          return audio.currentSrc!==previous&&audio.currentTime>.2&&document.querySelector('.directory-mall__sound').dataset.status==='playing';
        },source);
        assert.equal(await controls.isVisible(),false,'Changing songs must leave idle controls hidden');
      }
      report.music=await page.evaluate(()=>{window.__mallMusicUiObserver.disconnect();return window.__mallMusicUi;});
      assert.deepEqual(report.music.texts,[],'Starting or changing music must not show text');
      assert.deepEqual(report.music.reveals,[],'Audio state changes must not briefly reveal controls');
      assert(report.music.statuses.includes('loading')&&report.music.statuses.includes('playing'),'Exercise actual audio loading and playback');
      await wakeControls();
    }
    await pause.click();await frame.waitForFunction(()=>window.__atrium.state.paused);
    await page.waitForFunction(()=>document.querySelector('.directory-mall > audio').paused);
    await mall.locator('.directory-mall__play').waitFor();
    if(profile==='desktop'||mobile){
      await page.waitForTimeout(2250);
      assert.equal(await controls.isVisible(),true,'Paused playback must keep its controls visible');
    }
    await mall.screenshot({path:`${output}/${profile}-paused.png`});
    await page.locator('.store-directory__footer').scrollIntoViewIfNeeded();
    await frame.waitForFunction(()=>!window.__atrium.state.active);
    await mall.scrollIntoViewIfNeeded();await frame.waitForFunction(()=>window.__atrium.state.active);
    assert.equal(await frame.evaluate(()=>window.__atrium.state.paused),true,'Returning to the view must preserve a deliberate pause');
    await mall.locator('.directory-mall__play').click();
    await frame.waitForFunction(()=>!window.__atrium.state.paused);
    await page.waitForFunction(()=>!document.querySelector('.directory-mall > audio').paused);
    await sound.click();assert.equal(await mall.getAttribute('data-sound'),'off');
    await mall.click({position:{x:30,y:30}});await frame.waitForFunction(()=>window.__atrium.state.paused);
    assert.equal(await mall.getAttribute('data-sound'),'off','The scene surface must not enable sound');
    if(mobile)await mall.locator('.directory-mall__play').tap();
    else await mall.press('Space');
    await frame.waitForFunction(()=>!window.__atrium.state.paused);
    if(profile==='desktop'){
      await page.waitForTimeout(2250);
      assert.equal(await controls.isVisible(),true,'Keyboard focus must keep controls visible while playing');
    }
    const fullscreen=mall.locator('.directory-mall__fullscreen');
    if(mobile)await fullscreen.tap();else await fullscreen.click();
    await page.locator('.directory-mall[data-fullscreen=true]').waitFor();
    if(mobile){
      assert.equal(await mall.getAttribute('role'),'dialog');
      await controls.waitFor({state:'hidden'});
      await mall.tap({position:{x:30,y:30}});
      await controls.waitFor({state:'visible'});
      assert.equal(await frame.evaluate(()=>window.__atrium.state.paused),false,'Waking fullscreen controls must preserve playback');
      await page.keyboard.press('Tab');assert(await mall.evaluate(el=>el.contains(document.activeElement)));
      await page.keyboard.press('Escape');
    }else{
      if(profile==='desktop'){
        await controls.waitFor({state:'hidden'});
        const view=await mall.boundingBox();
        await page.mouse.move(view.x+view.width/2,view.y+30);
        await controls.waitFor({state:'visible'});
        assert.equal(await frame.evaluate(()=>window.__atrium.state.paused),false,'Revealing fullscreen controls must preserve playback');
      }
      await fullscreen.click();
    }
    await page.waitForFunction(()=>!document.querySelector('.directory-mall').hasAttribute('data-fullscreen'));
    await wakeControls();
    await pause.click();
    await page.emulateMedia({reducedMotion:'reduce'});await page.emulateMedia({reducedMotion:'no-preference'});
    assert.equal(await mall.getAttribute('data-paused'),'true','Changing the motion preference must not undo a manual pause');
    assert.deepEqual(report.errors,[]);
    report.events=await page.evaluate(()=>window.__mallLoadingEvents);
    report.success=true;
  }catch(error){report.failure=error.stack;throw error;}
  finally{
    reports.push(report);await writeFile(output+'/ui-results.json',JSON.stringify(reports,null,2));
    await context.close();await browser.close();
    console.log(JSON.stringify({profile,success:report.success,events:report.events,errors:report.errors,failure:report.failure}));
  }
}
