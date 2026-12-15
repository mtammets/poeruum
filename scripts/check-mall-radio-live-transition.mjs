/* global document, window */
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {chromium} from '@playwright/test'
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000}})
const report={errors:[],samples:[],passed:false};let latest=null
await page.addInitScript(()=>{
 const Native=window.AudioContext;window.__radioGains=[]
 window.AudioContext=class extends Native{createMediaElementSource(audio){const node=super.createMediaElementSource(audio),connect=node.connect.bind(node);node.connect=(output,...args)=>{window.__radioGains.push({audio,output});return connect(output,...args)};return node}}
})
page.on('pageerror',e=>report.errors.push(e.message))
page.on('response',async r=>{if(new URL(r.url()).pathname==='/api/mall/radio'&&r.ok())try{latest=await r.json()}catch{ /* Ignore a response cancelled during navigation. */ }})
try{
 await page.goto('http://kaubamaja.localhost:5177/?theme=default&mall=3d')
 await page.locator('.directory-mall[data-state=ready]').waitFor({timeout:90000})
 await page.waitForFunction(()=>!document.querySelector('.directory-mall__sound').disabled)
 await page.locator('.directory-mall__sound').click()
 await page.waitForFunction(()=>[...document.querySelectorAll('audio')].some(a=>!a.paused&&a.readyState>=3))
 const first=latest?.playbackId;let changedAt=0,firstKind=latest?.media?.kind
 for(let i=0;i<480;i++){
  const sample=await page.evaluate(()=>({at:Date.now(),media:[...document.querySelectorAll('audio')].map(a=>({active:a.dataset.radioActive==='true',playing:!a.paused&&!a.ended,time:a.currentTime,duration:a.duration,
   asset:a.currentSrc.startsWith('blob:')?'clip':a.currentSrc.split('/').pop(),gain:window.__radioGains.find(g=>g.audio===a)?.output.gain.value??0,error:a.error?.code??null}))}))
  report.samples.push({...sample,source:latest?{state:latest.state,playbackId:latest.playbackId,position:latest.position,duration:latest.duration,crossfade:latest.crossfade,overlay:!!latest.overlay,kind:latest.media?.kind}:null})
  if(latest?.playbackId!==first&&!changedAt)changedAt=Date.now()
  if(changedAt&&Date.now()-changedAt>10000)break
  await page.waitForTimeout(500)
 }
 assert.ok(changedAt,'Observe one real Siirus track boundary')
 report.mixedFrames=report.samples.filter(s=>s.media.slice(0,2).filter(m=>m.playing&&m.gain>.02).length>=2).length
 report.overlayFrames=report.samples.filter(s=>s.media[2]?.playing).length
 report.observedCrossfade=report.samples.some(s=>s.source?.crossfade)
 report.firstKind=firstKind
 if(report.observedCrossfade)assert.ok(report.mixedFrames>=2,'An actual Siirus crossfade must mix both songs')
 else assert.ok(report.samples.some(s=>s.source?.kind==='announcement'),'A notice boundary is not a music crossfade')
 assert.ok(report.samples.every(s=>s.media.every(m=>!m.error)))
 assert.deepEqual(report.errors,[]);report.passed=true
 console.log(JSON.stringify({passed:report.passed,seconds:(report.samples.at(-1).at-report.samples[0].at)/1000,mixedFrames:report.mixedFrames,observedCrossfade:report.observedCrossfade,firstKind,errors:report.errors}))
}finally{await writeFile('output/mall-web/radio-live-transition.json',JSON.stringify(report,null,2));await browser.close()}
