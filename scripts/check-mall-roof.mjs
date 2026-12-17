/* global __roofReview */
import {chromium,webkit,devices} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const phase=process.argv[2]||'after',profile=process.env.ROOF_PROFILE||'desktop',out=`output/roof-led-20261216/${phase}`;
await mkdir(out,{recursive:true});
const report={phase,profile,localOnly:true,errors:[],views:[]};
const browser=await (profile==='phone'?webkit:chromium).launch({headless:true,...(profile==='phone'?{}:{channel:'chrome'})});
try{
  const context=await browser.newContext(profile==='phone'?devices['iPhone 13']:{viewport:{width:1680,height:1180}});
  const hook=`window.__roofReview={
    layout(){return layout;},
    async view(name){
      manual=true;paused=true;scenery.reset(stage);stage.cancelPreload();doors.setCeiling('off');doors.update(simulation,0,time);
      const poses={up:[[5,3.2,6],[-1,11.45,-7],64],seam:[[-1.2,7.8,0],[-10,12.1,-13.5],65],cafe:[[-6.5,8.1,-11.8],[-13,14.4,-18],72],north:[[0,7.6,-21],[0,11.45,-33],70],east:[[22,7.4,1],[32,11.45,-1],70],west:[[-22,7.4,-1],[-32,11.45,1],70]};
      const [eye,aim,fov]=poses[name]||[[0,60,-14.01],[0,11.45,-14],60];
      const shot={id:'roof-review:'+name,x:aim[0],height:aim[1],z:aim[2],offset:eye.map((v,i)=>v-aim[i]),perspective:name!=='plan',width:104,fov,space:name==='plan'?'exterior':'interior',motion:{zoom:1}};
      await stage.prime(shot);stage.setShot(shot);doors.update(simulation,0,time);stage.render(null,0);
    },
    mode(mode){doors.setCeiling(mode);doors.update(simulation,0,time);stage.render(null,0);return{glError:stage.renderer.getContext().getError(),ceiling:doors.ceiling,scene:stage.diagnostics};}
  };`;
  for(const name of['mall.js','mall-ceiling.js'])await context.route('**/kaubamaja3d/atrium/'+name,async route=>{
    let body=await readFile('public/kaubamaja3d/atrium/'+name,'utf8');
    body=name==='mall.js'?body+hook:body.replace('showClock=null){','showClock=null){displayLevel={value:1};showClock=null;');
    await route.fulfill({contentType:'text/javascript',body});
  });
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))report.errors.push(m.text());});
  await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d',{waitUntil:'domcontentloaded'});
  await page.addStyleTag({content:'.directory-mall{height:'+(profile==='phone'?600:900)+'px!important;aspect-ratio:auto!important}'});
  await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:120000});
  const frame=page.frames().find(f=>f.url().includes('/kaubamaja3d/atrium/'));
  await writeFile(out+'/layout.json',JSON.stringify(await frame.evaluate(()=>__roofReview.layout()),null,2));
  for(const name of profile==='phone'?['up','seam','cafe']:['plan','up','seam','cafe','north','east','west']){
    await frame.evaluate(name=>__roofReview.view(name),name);
    const modes=name==='plan'||name==='cafe'?['off']:name==='up'?['off','wood','coffers','sky','sunset']:['off','wood','coffers'];
    for(const mode of modes){
      const state=await frame.evaluate(mode=>__roofReview.mode(mode),mode);assert.equal(state.glError,0);
      assert.equal(state.ceiling.visible,name!=='plan'&&mode!=='off');assert.equal(state.ceiling.drawCalls,Number(state.ceiling.visible));assert.equal(state.ceiling.videoDecoders,0);
      if(phase!=='before')assert.equal(state.ceiling.mapping,'structural-bays');
      await page.waitForTimeout(100);
      const filename=name+'-'+mode+'.png';await page.locator('.directory-mall').screenshot({path:out+'/'+filename});
      report.views.push({name,mode,filename,...state});
    }
    console.log(JSON.stringify({view:name,modes:modes.length}));
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
  await writeFile(out+'/verification.json',JSON.stringify(report,null,2));
  await writeFile(out+'/review.html','<!doctype html><meta charset="utf-8"><title>Katuse ja LED-lae kontroll</title><style>body{background:#18352b;color:#f3ecdd;font:16px system-ui;margin:24px}main{display:grid;grid-template-columns:1fr 1fr;gap:20px}figure{margin:0}img{width:100%;display:block}figcaption{padding:8px}</style><h1>Katus ja LED-lagi · '+phase+'</h1><main>'+report.views.map(v=>'<figure><img src="'+v.filename+'"><figcaption>'+v.name+' · '+v.mode+'</figcaption></figure>').join('')+'</main>');
  await browser.close();
}
