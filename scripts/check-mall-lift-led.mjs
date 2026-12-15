import { checkLiftLedGlass } from './check-mall-lift-led-glass.mjs'
/* global window */
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium, webkit, devices } from '@playwright/test'

const origin = process.env.MALL_CHECK_ORIGIN || 'http://kaubamaja.localhost:5177'
const out = 'output/lift-led'
await mkdir(out, { recursive: true })
const source = await readFile('public/kaubamaja3d/atrium/mall.js', 'utf8')
// Test-only access. Synthetic visitors stay in this isolated browser and never
// enter analytics, the public live feed, a Pi or a Siirus player.
const hook = `
window.__liftAudit={
 async led(mode){return doors.setLiftLed({...((await import('./lift-led-settings.js')).DEFAULT_LIFT_LED),mode});},
 async back(){manual=true;const shot={...liftShot(layout.lift,compact()),id:'audit:lift-front',offset:[-7,1,-7],motion:null};await stage.prime(shot);stage.setShot(shot);},
 async select(){manual=true;paused=false;stage.cancelPreload();const shot=liftShot(layout.lift,compact());await stage.prime(shot);stage.setShot(shot);},
 start(){externalTest=true;simulation.canAppear=()=>true;simulation.canRetire=()=>true;simulation.cafeEnabled=false;
  const stamp=new Date().toISOString();simulation.observe({server_time:stamp,stores:latest.stores,events:[],visitors:[{id:'local-lift-check',store_id:null,entered_at:stamp,seen_at:stamp,activity_at:stamp}]});
  this.advance(25);const a=simulation.actors.get('local-lift-check');if(!simulation.cafe.visit(a,{via:'lift'}))throw Error('Lift visit did not start');
 },
 advance(seconds){for(let i=0;i<seconds*30;i++){time+=1/30;advanceWorld(1/30);}},
 until(phase){for(let i=0;i<240*30;i++){const a=simulation.actors.get('local-lift-check');if(a.phase===phase)return;this.advance(1/30);}throw Error('Lift phase not reached: '+phase);},
 get actor(){return simulation.actors.get('local-lift-check');},
 get framing(){return [0.065,2.95,5.85].map(floorHeight=>assessShot(stage,liftActivityShots(layout.lift,compact())[0],{...this.actor,x:layout.lift.x,z:layout.lift.z,floorHeight}));},
 reset(){this.began=performance.now();this.frames=renderCount;frameTimes.length=0;},
 read(){return{...window.__atrium.state,liftLed:window.__atrium.liftLed,lift:window.__atrium.lift,timing:window.__atrium.timing,fpsMeasured:(renderCount-this.frames)*1000/(performance.now()-this.began)};}
};`
const profiles = [
  { name: 'desktop', engine: chromium, context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 } },
  { name: 'phone', engine: webkit, context: { ...devices['iPhone 13'] } },
  { name: 'tablet', engine: webkit, context: { ...devices['iPad Pro 11'] } },
]
const report = []
for (const profile of profiles.filter(p => !process.argv[2] || process.argv[2] === p.name)) {
  const browser = await profile.engine.launch({ headless: true, ...(profile.engine === chromium ? { channel: 'chrome' } : {}) })
  const result = { name: profile.name, errors: [], samples: [] }; report.push(result)
  try {
    const context = await browser.newContext(profile.context)
    result.glass=await checkLiftLedGlass(context,origin)
    await context.route('**/rest/v1/rpc/get_directory_presentation', r => r.fulfill({ json: { view: '3d', revision: 0 } }))
    await context.route('**/rest/v1/rpc/get_directory_campaign_v2', r => r.fulfill({ json: { theme: 'christmas', mode: 'off', revision: 2, serverNow: new Date().toISOString() } }))
    await context.route('**/functions/v1/**', r => r.fulfill({ json: { ok: true } }))
    await context.route('**/api/mall/lift-led', r => r.fulfill({ json: { version:1,revision:0,mode:'visual',brandName:'Poeruum',message:'RUUM ON SINU',website:'POERUUM.EE',primary:'#265f43',accent:'#e5f25a',logoUrl:'' } }))
    await context.route('**/api/mall/live', r => r.fulfill({ json: { version: 1, state: 'live', observedAt: new Date().toISOString(), hall: 0, stores: [] } }))
    await context.route('**/api/mall/radio', r => r.fulfill({ json: { version: 1, state: 'unavailable', observedAt: null, serverNow: new Date().toISOString() } }))
    await context.route('**/kaubamaja3d/atrium/mall.js', r => r.fulfill({ contentType: 'text/javascript', body: source + hook }))
    const page = await context.newPage(); page.on('pageerror', e => result.errors.push(e.message))
    await page.goto(`${origin}/?theme=default&mall=3d`)
    await page.locator('.directory-mall[data-state=ready]').waitFor({ timeout: 90000 })
    const frame = page.frames().find(f => f.url().includes('/kaubamaja3d/atrium/'))
    await page.locator('.directory-mall__fullscreen').click({ force: true })
    await page.locator('.directory-mall[data-fullscreen=true]').waitFor()
    await frame.waitForFunction(() => !window.__atrium.state.quality.replacingView && !window.__atrium.state.preparingShot)
    await frame.evaluate(() => window.__liftAudit.select())
    await frame.waitForFunction(() => window.__atrium.state.shot === 'scenery:lift')
    const sample = async mode => {
      await frame.evaluate(() => window.__liftAudit.reset()); await page.waitForTimeout(6000)
      const state = await frame.evaluate(() => window.__liftAudit.read()); result.samples.push({ ...state, check: mode })
      assert.ok(state.fpsMeasured > 20, `${profile.name}: ${state.fpsMeasured} FPS`)
      assert.ok(state.quality.cache.bytes <= state.quality.cache.budget)
      await page.locator('.directory-mall').screenshot({ path: `${out}/${profile.name}-${mode}.png` })
      console.log(JSON.stringify({ profile: profile.name, mode, fps: state.fpsMeasured, resolution: state.resolution, calls: state.drawCalls }))
    }
    await sample('visual')
    await frame.evaluate(() => window.__liftAudit.led('off'));await sample('off')
    await frame.evaluate(() => window.__liftAudit.led('brand'));await sample('brand')
    await frame.evaluate(() => window.__liftAudit.led('visual'));await frame.evaluate(() => window.__liftAudit.back());await sample('front')
    await frame.evaluate(() => window.__liftAudit.select())
    await frame.evaluate(() => { window.__liftAudit.start(); window.__liftAudit.until('lift_board') })
    result.framing = await frame.evaluate(() => window.__liftAudit.framing.map(f => ({ fits: f.fits, clear: f.clear, top: f.top, bottom: f.bottom })))
    assert.ok(result.framing.every(f => f.fits && f.clear), JSON.stringify(result.framing))
    await page.waitForTimeout(600)
    await page.locator('.directory-mall').screenshot({ path: `${out}/${profile.name}-boarding.png` })
    await frame.evaluate(() => { window.__liftAudit.until('lift_ride'); window.__liftAudit.advance(2) })
    await sample('riding')
    await frame.evaluate(() => window.__liftAudit.until('cafe_seated'))
    await frame.evaluate(() => window.__liftAudit.until('lift_board'))
    await page.waitForTimeout(600)
    await page.locator('.directory-mall').screenshot({ path: `${out}/${profile.name}-upper.png` })
    await frame.evaluate(() => { window.__liftAudit.advance(35); if (!window.__liftAudit.actor.lastCafe) throw Error('Return did not complete') })
    assert.deepEqual(result.errors, [])
  } finally {
    await browser.close()
    await writeFile(`${out}/browser-verification.json`, JSON.stringify(report, null, 2))
  }
}
