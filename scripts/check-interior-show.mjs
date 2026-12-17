/* global window, document, __atrium, __showCheck, __showReview */
import {chromium,webkit,devices} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const profile=process.env.SHOW_PROFILE||'desktop',out=process.env.SHOW_OUTPUT||`output/interior-show-v5/${profile}`,origin=process.env.MALL_ORIGIN||'http://kaubamaja.localhost:5177';
await mkdir(out,{recursive:true});
const profiles={desktop:{engine:chromium,launch:{channel:'chrome'},options:{viewport:{width:1680,height:1050}}},phone:{engine:webkit,launch:{},options:devices['iPhone 13']},tablet:{engine:webkit,launch:{},options:devices['iPad Pro 11']}};
const config=profiles[profile],browser=await config.engine.launch({headless:true,...config.launch}),report={profile,errors:[]};
try{
 const context=await browser.newContext({...config.options,...(process.env.SHOW_RECORD?{recordVideo:{dir:out,size:{width:1280,height:800}}}:{})});
 if(process.env.PANORAMA_FORWARDED_HOST)await context.route(origin+'/**',r=>r.continue({headers:{...r.request().headers(),'x-forwarded-host':process.env.PANORAMA_FORWARDED_HOST}}));
 const source=await readFile('public/kaubamaja3d/atrium/mall.js','utf8');
 const hook=`window.__showCheck={async shot(kind='cafe'){manual=true;scenery.reset(stage);stage.cancelPreload();const shot=kind==='outside'?sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:facade'):kind==='overview'?sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:atrium'):kind==='lift'?liftShot(layout.lift,compact()):kind==='cafe'?sceneryShots(layout,stage.aspect).find(s=>s.id==='scenery:cafe'):kind==='west'?{id:'review-panorama-west',x:-35.4,z:-2,height:8.4,offset:[10,0,9],perspective:true,fov:66,motion:{zoom:1}}:{id:'review-panorama-front',x:0,z:10.6,height:8.6,offset:[-7,0,-18],perspective:true,fov:48,motion:{zoom:1}};await stage.prime(shot);stage.setShot(shot);return shot.id;},get clock(){return ledRest;}};`;
 const panorama=await readFile('public/kaubamaja3d/atrium/mall-interior-panorama.js','utf8');
 await context.route('**/kaubamaja3d/atrium/mall.js',r=>r.fulfill({contentType:'text/javascript',body:source+hook}));
 await context.route('**/kaubamaja3d/atrium/mall-interior-panorama.js',r=>r.fulfill({contentType:'text/javascript',body:panorama.replace(' function update(dt){',' window.__showReview={seek(value){elapsed=value;ended=false;update(0);},material};\n function update(dt){')}));
 await context.route('**/rest/v1/rpc/get_directory_presentation',r=>r.fulfill({json:{view:'3d',revision:0}}));
 await context.route('**/rest/v1/rpc/get_directory_campaign_v2',r=>r.fulfill({json:{theme:'christmas',mode:'off',revision:2,serverNow:new Date().toISOString()}}));
 await context.route('**/functions/v1/**',r=>r.fulfill({json:{ok:true}}));
 await context.route('**/api/mall/live',r=>r.fulfill({json:{version:1,state:'live',observedAt:new Date().toISOString(),hall:0,stores:[]}}));
 await context.route('**/api/mall/radio',r=>r.fulfill({json:{version:1,state:'unavailable',observedAt:null,serverNow:new Date().toISOString()}}));
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))report.errors.push(m.text());});
 await page.goto(origin+'/?theme=default&mall=3d');await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:90000});
 const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));await frame.waitForFunction(()=>window.__showReview&&__atrium.panorama.ready);
 const show=async kind=>{const id=await frame.evaluate(k=>__showCheck.shot(k),kind);await frame.waitForFunction(id=>__atrium.state.shot===id&&!__atrium.state.preparingShot&&!__atrium.state.quality?.replacingView,id,{timeout:60000});};
 await show('cafe');report.initial=await frame.evaluate(()=>({panorama:__atrium.panorama,state:__atrium.state}));assert.equal(report.initial.panorama.videoDecoders,0);assert.equal(report.initial.panorama.panes,72);
 report.scenes=[];
 for(const [name,time] of [['sketch',2.2],['rooms',8.5],['invitation',14],['brand',21],['open',25],['address',29],['city',36]]){
  await frame.evaluate(t=>__showReview.seek(t),time);await page.waitForTimeout(150);
  await page.locator('.directory-mall').screenshot({path:`${out}/${name}.png`});report.scenes.push({name,state:await frame.evaluate(()=>__atrium.panorama)});
 }
 for(const kind of ['front','west','overview']){await show(kind);await frame.evaluate(()=>__showReview.seek(8.5));await page.waitForTimeout(200);await page.locator('.directory-mall').screenshot({path:`${out}/${kind}.png`});}
 await show('cafe');await frame.evaluate(()=>__showReview.seek(0));
 const before=await frame.evaluate(()=>({wall:performance.now(),p:__atrium.panorama}));
 await page.waitForTimeout(12500);
 report.motion=await frame.evaluate(before=>({seconds:(performance.now()-before.wall)/1000,showSeconds:__atrium.panorama.time-before.p.time,updates:__atrium.panorama.animationFrames-before.p.animationFrames,fps:__atrium.state.fps,timing:__atrium.timing}),before);
 assert.ok(report.motion.updates/report.motion.seconds>25,'animation advances at the rendered frame rate');
 assert.equal(await frame.evaluate(()=>__atrium.panorama.textureVersion),before.p.textureVersion,'static artwork must not upload every frame');
 await page.locator('.directory-mall').press('Space');await frame.waitForFunction(()=>__atrium.state.paused&&!__atrium.panorama.playing);
 const frozen=await frame.evaluate(()=>__atrium.panorama.time);await page.waitForTimeout(300);assert.equal(await frame.evaluate(()=>__atrium.panorama.time),frozen);
 await page.locator('.directory-mall').press('Space');await page.emulateMedia({reducedMotion:'reduce'});await frame.waitForFunction(()=>__atrium.panorama.reducedMotion&&!__atrium.panorama.playing);
 const reduced=await frame.evaluate(()=>__atrium.panorama.time);await page.waitForTimeout(300);assert.equal(await frame.evaluate(()=>__atrium.panorama.time),reduced);
 await page.emulateMedia({reducedMotion:'no-preference'});await frame.waitForFunction(()=>__atrium.panorama.playing);
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await frame.waitForFunction(()=>!__atrium.state.active&&!__atrium.panorama.playing);
 const hidden=await frame.evaluate(()=>__atrium.panorama.time);await page.waitForTimeout(300);assert.equal(await frame.evaluate(()=>__atrium.panorama.time),hidden);
 await page.locator('.directory-mall').scrollIntoViewIfNeeded();await frame.waitForFunction(()=>__atrium.panorama.playing);
 await show('outside');await frame.waitForFunction(()=>__atrium.facade.playing);assert.equal(await frame.evaluate(()=>__atrium.panorama.visible||__atrium.panorama.playing),false);
 await show('cafe');await frame.waitForFunction(()=>__atrium.panorama.playing&&!__atrium.facade.playing);report.lifecycle={pause:true,reducedMotion:true,offscreen:true,exterior:true};
 if(process.env.SHOW_FULL_CYCLE){
  await frame.evaluate(()=>__showReview.seek(0));
  const started=await frame.evaluate(()=>({time:performance.now(),cycle:__atrium.ledRest.cycles}));
  await frame.waitForFunction(cycle=>__atrium.ledRest.cycles>cycle&&__atrium.ledRest.phase==='fade-out',started.cycle,{timeout:55000});
  const ending=await frame.evaluate(()=>({rest:__atrium.ledRest,panorama:__atrium.panorama,ceiling:__atrium.ceiling}));
  assert.equal(ending.panorama.time,42);assert.equal(ending.panorama.chapter,'city');assert.ok(ending.rest.level>.9);
  await frame.waitForFunction(()=>__atrium.ledRest.phase==='quiet',null,{timeout:10000});
  const quiet=await frame.evaluate(()=>({wall:performance.now(),rest:__atrium.ledRest,lift:__atrium.liftLed,ceiling:__atrium.ceiling,panorama:__atrium.panorama}));
  assert.equal(quiet.ceiling.visible,false);assert.equal(quiet.panorama.visible,false);
  await page.locator('.directory-mall').screenshot({path:`${out}/quiet.png`});
  await page.waitForTimeout(500);assert.ok((await frame.evaluate(()=>__atrium.liftLed.time))>quiet.lift.time);
  await show('outside');await frame.waitForFunction(()=>__atrium.facade.playing);const outside=await frame.evaluate(()=>({rest:__atrium.ledRest,facade:__atrium.facade}));
  await page.waitForTimeout(600);const outsideLater=await frame.evaluate(()=>({rest:__atrium.ledRest,facade:__atrium.facade}));assert.equal(outside.rest.elapsed,outsideLater.rest.elapsed);assert.ok(outsideLater.facade.time>outside.facade.time);
  await show('cafe');
  await page.locator('.directory-mall').press('Space');await frame.waitForFunction(()=>__atrium.state.paused);
  const frozen=await frame.evaluate(()=>__atrium.ledRest.elapsed);await page.waitForTimeout(250);assert.equal(await frame.evaluate(()=>__atrium.ledRest.elapsed),frozen);
  await page.locator('.directory-mall').press('Space');
  await frame.waitForFunction(()=>__atrium.ledRest.phase==='fade-in',null,{timeout:45000});
  const returning=await frame.evaluate(()=>({rest:__atrium.ledRest,panorama:__atrium.panorama,ceiling:__atrium.ceiling}));
  assert.ok(returning.panorama.time<1);assert.equal(returning.ceiling.scene,'coffers');
  assert.ok(Math.abs(returning.rest.seconds-quiet.rest.seconds-30)<.2);
  await frame.waitForFunction(()=>__atrium.ledRest.phase==='playing'&&__atrium.panorama.time>2);
  report.cycle={passed:true,quietSeconds:returning.rest.seconds-quiet.rest.seconds,ending,returning};
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
 if(process.env.SHOW_RECORD){await context.close();report.video=await page.video().path();}
 console.log(JSON.stringify({profile,passed:report.passed,motion:report.motion,video:report.video}));
}finally{await writeFile(`${out}/verification.json`,JSON.stringify(report,null,2));await browser.close();}
