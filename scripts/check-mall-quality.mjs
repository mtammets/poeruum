/* global window */
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium, webkit, devices } from '@playwright/test'

const origin = process.env.MALL_CHECK_ORIGIN || 'http://kaubamaja.localhost:5177'
const out = 'output/mall-web/adaptive-quality'
await mkdir(out, { recursive: true })
const scene = await readFile('public/kaubamaja3d/atrium/mall.js', 'utf8')
// Test-only access. The production renderer and quality policy run unmodified.
const hook = `
window.__qualityCheck={stage,resumeTour(){manual=false;},
 select(){manual=true;stage.cancelPreload();stage.setShot({...entry(),motion:{zoom:1,seconds:1}});},
 preload(i){const shot=sceneryShots(layout,stage.aspect)[i];stage.preload(shot,true);this.planned=shot;return shot.id;},
 commit(){return stage.commitShot(this.planned);},
 reset(){frameTimes.length=0;this.start=performance.now();this.frames=renderCount;},
 read(){const gl=stage.renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info');return{
  ...window.__atrium.state,timing:window.__atrium.timing,
  fpsMeasured:(renderCount-this.frames)*1000/(performance.now()-this.start),
  gpu:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)};},
 restore(){stage.renderer.forceContextLoss();setTimeout(()=>stage.renderer.forceContextRestore(),150);}
};`
const profiles = [
  { name: 'desktop-retina', kind: 'desktop', engine: chromium, context: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 } },
  { name: 'iphone-webkit', kind: 'phone', engine: webkit, context: { ...devices['iPhone 13'] } },
  { name: 'ipad-webkit', kind: 'tablet', engine: webkit, context: { ...devices['iPad Pro 11'] } },
]
const report = []
for (const p of profiles.filter(p => !process.argv[2] || p.name === process.argv[2])) {
  const browser = await p.engine.launch({ headless: true, ...(p.engine === chromium ? { channel: 'chrome' } : {}) })
  const errors = [], result = { name: p.name, samples: [], errors }
  report.push(result)
  try {
    let crowdCount = 0
    const context = await browser.newContext({ ...p.context, reducedMotion: 'no-preference' })
    await context.route('**/rest/v1/rpc/get_directory_presentation', r => r.fulfill({ json: { view: '3d', revision: 0 } }))
    await context.route('**/rest/v1/rpc/get_directory_campaign_v2', r => r.fulfill({ json: { theme: 'christmas', mode: 'off', revision: 0, serverNow: new Date().toISOString() } }))
    await context.route('**/functions/v1/**', r => r.fulfill({ json: { ok: true } }))
    await context.route('**/api/mall/live', r => r.fulfill({ json: { version: 1, state: 'live', observedAt: new Date().toISOString(), hall: crowdCount, stores: [] } }))
    await context.route('**/api/mall/radio', r => r.fulfill({ json: { version: 1, state: 'unavailable', observedAt: null, serverNow: new Date().toISOString(), trackId: null, playbackId: null, position: 0, duration: 0, volume: 0 } }))
    await context.route('**/kaubamaja3d/atrium/mall.js', r => r.fulfill({ contentType: 'text/javascript', body: scene + hook }))
    const page = await context.newPage()
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(90000)
    const start = Date.now()
    await page.goto(`${origin}/?theme=default&mall=3d`)
    await page.locator('.directory-mall[data-state=ready]').waitFor()
    const frame = page.frames().find(f => f.url().includes('/kaubamaja3d/atrium/'))
    await frame.waitForFunction(() => window.__qualityCheck)
    result.loadedMs = Date.now() - start
    console.log(`${p.name} ready in ${result.loadedMs}ms`)
    const settled = async () => {
      await frame.waitForFunction(() => !window.__atrium.state.quality.replacingView && !window.__atrium.state.preparingShot)
    }
    const sample = async mode => {
      await settled()
      await frame.evaluate(() => window.__qualityCheck.reset())
      await page.waitForTimeout(6000)
      const data = await frame.evaluate(() => window.__qualityCheck.read())
      assert.equal(data.quality.kind, p.kind)
      assert.ok(data.resolution[0] * data.resolution[1] <= data.quality.pixels)
      assert.ok(data.quality.cache.bytes <= data.quality.cache.budget)
      assert.ok(data.quality.cache.peakBytes <= data.quality.cache.budget)
      assert.ok(data.quality.tileBytes < 4 * 1024 * 1024, 'No full-screen HDR scratch allocation')
      assert.ok(data.fpsMeasured > 20, `Unexpectedly low frame rate: ${data.fpsMeasured}`)
      result.samples.push({ ...data, mode })
      console.log(JSON.stringify({ profile: p.name, mode, resolution: data.resolution, fps: data.fpsMeasured, p95: data.timing.p95, level: data.quality.level, targets: data.quality.cache.targets }))
      await page.locator('.directory-mall').screenshot({ path: `${out}/${p.name}-${mode}.png`, scale: 'device' })
      await writeFile(`${out}/verification.json`, JSON.stringify(report, null, 2))
    }
    await frame.evaluate(() => window.__qualityCheck.select())
    await sample('embedded')
    await page.locator('.directory-mall__fullscreen').click({ force: true })
    await page.locator('.directory-mall[data-fullscreen=true]').waitFor()
    await sample('fullscreen')
    for (const i of [1, 2, 3, 7, 8]) {
      const began = Date.now()
      await frame.evaluate(i => window.__qualityCheck.preload(i), i)
      await frame.waitForFunction(() => window.__qualityCheck.stage.hasShot(window.__qualityCheck.planned))
      assert.equal(await frame.evaluate(() => window.__qualityCheck.commit()), true)
      const state = await frame.evaluate(() => window.__atrium.state)
      assert.ok(state.quality.cache.bytes <= state.quality.cache.budget)
      result.preparation ||= []
      result.preparation.push({ ms: Date.now() - began, shot: state.shot, cache: state.quality.cache })
    }
    // Rotation/resizes exercise retaining the old complete view while replacing it.
    await frame.evaluate(() => { window.__resizeStates = []; window.__resizeTimer = setInterval(() => window.__resizeStates.push(window.__atrium.state), 50) })
    await page.setViewportSize({ width: p.context.viewport.height, height: p.context.viewport.width })
    await sample('rotated')
    const retained = await frame.evaluate(() => { clearInterval(window.__resizeTimer); return window.__resizeStates })
    assert.ok(retained.some(s => s.quality.replacingView), 'Resize should preserve a ready background')
    assert.ok(retained.every(s => s.backgroundResolution && s.quality.cache.bytes <= s.quality.cache.budget))
    result.retainedDuringResize = true
    if (p.engine === chromium) {
      await page.locator('.directory-mall').focus(); await page.keyboard.press('Space')
      await frame.waitForFunction(() => window.__atrium.state.paused)
      await page.setViewportSize(p.context.viewport)
      await settled()
      const pausedFrame = await frame.evaluate(() => window.__atrium.state)
      assert.equal(pausedFrame.paused, true)
      assert.ok(pausedFrame.backgroundResolution)
      await page.waitForTimeout(500)
      assert.equal(await frame.evaluate(() => window.__atrium.state.renderedFrames), pausedFrame.renderedFrames)
      result.pausedResize = true
      await page.keyboard.press('Space')
      // Exercise the real director and simulation while public live counts fill.
      crowdCount = 24
      await frame.evaluate(() => { window.__qualityCheck.reset(); window.__qualityCheck.stage.cancelPreload() })
      await frame.waitForFunction(() => window.__atrium.state.representedVisitors === 24)
      await frame.evaluate(() => window.__qualityCheck.resumeTour())
      await page.waitForTimeout(30000)
      const crowded = await frame.evaluate(() => window.__qualityCheck.read())
      assert.ok(crowded.people > 0)
      assert.ok(crowded.director.cuts > 0)
      assert.ok(crowded.fpsMeasured > 20)
      assert.ok(crowded.quality.cache.bytes <= crowded.quality.cache.budget)
      result.crowded = crowded
      console.log(JSON.stringify({ profile: p.name, crowd: crowded.people, represented: crowded.representedVisitors, fps: crowded.fpsMeasured, cuts: crowded.director.cuts }))
      const level = await frame.evaluate(() => window.__atrium.state.quality.level)
      await frame.evaluate(() => window.__qualityCheck.restore())
      await frame.waitForFunction(level => window.__atrium.state.quality.level < level && window.__atrium.state.cachedShots > 0, level)
      await page.locator('.directory-mall[data-state=ready]').waitFor()
      await sample('context-restored')
      result.recoveredContext = true
      await page.reload()
      await page.locator('.directory-mall[data-state=ready]').waitFor()
      const next = page.frames().find(f => f.url().includes('/kaubamaja3d/atrium/'))
      const recovery = await next.evaluate(() => window.__atrium.state.quality)
      assert.equal(recovery.antialias, false)
      assert.ok(recovery.level < level)
      result.savedRecovery = recovery
    }
    assert.deepEqual(errors, [])
  } catch (error) {
    result.failure = error.message
    throw error
  } finally {
    await writeFile(`${out}/verification.json`, JSON.stringify(report, null, 2))
    await browser.close()
  }
}
