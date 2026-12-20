/* global window, document */
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';

// Render the local client at its production origin, while intercepting every
// analytics/presence write. The production-only hook is exercised without
// creating fake visitors in the shared live feed.
const origin=process.env.MALL_REVIEW_URL||'http://kaubamaja.localhost:5177';
const story={slug:'reading-check',title:'Kohvikulugemise kontroll',category:'Poeruumi lood',author:'Test',publishedAt:'2026-12-20',
  intro:'Kuidas üks savikruus valmis sai.',image:'/images/kaubamaja-example-ceramics.webp',imageAlt:'Keraamika',imageCaption:'',
  opening:['Esimesest kruusist oma töökojani.','Iga ese sünnib oma tempos.'],quote:'Kohv ja ajaleht.',
  sections:[{title:'Töökoda',paragraphs:Array(12).fill('Keraamik vormis uue kruusi ning lasi sellel enne põletamist kuivada.')}]};
const entries=Object.fromEntries(['aries','taurus','gemini','cancer','leo','virgo','libra','scorpio','sagittarius','capricorn','aquarius','pisces'].map(key=>[key,'Täna on hea aeg võtta hetk iseendale. Loe rahulikult ja naudi kohvi.']));
const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Tallinn'}).format(new Date());
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await blockPreviewTelemetry(context);
  await context.addInitScript(()=>{
    window.__readingPayloads=[];const original=window.fetch;
    window.fetch=function(input,options){
      if(String(input).endsWith('/functions/v1/mall-presence'))window.__readingPayloads.push(JSON.parse(options.body));
      return original.call(this,input,options);
    };
  });
  await context.route('https://kaubamaja.poeruum.ee/**',async route=>{
    const url=new URL(route.request().url());
    await route.fulfill({response:await context.request.get(origin+url.pathname+url.search)});
  });
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,OPTIONS'};
  await context.route(url=>url.pathname.endsWith('/rest/v1/directory_stories'),route=>route.fulfill({headers,json:new URL(route.request().url()).searchParams.has('slug')?{story}:[{story}]}));
  await context.route(url=>url.pathname.endsWith('/rest/v1/daily_horoscopes'),route=>route.fulfill({headers,json:{date,entries}}));
  await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[],visitors:[]}}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const reading=active=>page.waitForFunction(active=>window.__readingPayloads.at(-1)?.reading_active===active,active,{timeout:10000});
  await page.goto('https://kaubamaja.poeruum.ee/?theme=default&mall=standard',{waitUntil:'domcontentloaded'});
  const hero=page.locator('.directory-story-hero');await hero.waitFor();await page.waitForTimeout(1400);console.log('Story preview visible');
  assert.equal(await page.evaluate(()=>window.__readingPayloads.some(p=>p.reading_active)),false);
  await hero.getByRole('button',{name:'Loe edasi',exact:true}).click();await reading(true);console.log('Expanded story reading');
  const journey=await page.evaluate(()=>window.__readingPayloads.at(-1).session_id);
  await hero.locator('.directory-story-hero__close').click();await reading(false);console.log('Closed story');
  await page.locator('#daily-horoscope-reading').scrollIntoViewIfNeeded();await reading(true);console.log('Horoscope reading');
  await page.evaluate(()=>window.scrollTo(0,0));await reading(false);
  await page.evaluate(()=>{const a=document.createElement('a');a.href='/lood/reading-check/';document.body.append(a);a.click();});
  await page.waitForURL('**/lood/reading-check/**');await reading(true);
  assert.equal(await page.evaluate(()=>window.__readingPayloads.at(-1).session_id),journey);
  assert.equal(await page.evaluate(()=>window.location.hash),'');
  const keys=await page.evaluate(()=>Object.keys(window.__readingPayloads.at(-1)));
  assert.deepEqual(keys,['session_id','store_id','product_id','view_id','view_started','leaving','reading_active']);
  await page.getByRole('link',{name:'Tagasi Poeruumi lugude juurde'}).click();await page.waitForURL('**/#poeruumi-lood');
  await reading(false);assert.equal(await page.evaluate(()=>window.__readingPayloads.at(-1).session_id),journey);
  assert.deepEqual(errors,[]);
  console.log('Chrome passed: collapsed hero excluded, expanded article tracked, closing cleared, horoscope tracked, standalone article and back preserve the same journey; no telemetry written.');
}finally{await browser.close();}
