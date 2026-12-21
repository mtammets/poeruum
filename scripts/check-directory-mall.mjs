/* global window, document, innerWidth, innerHeight, getComputedStyle */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { parse } from 'dotenv'
import { chromium } from '@playwright/test'
import { blockPreviewTelemetry } from './lib/block-preview-telemetry.mjs'

// Exercise the real production server locally. Settings are overridden only
// inside the test browser; all synthetic activity stays inside that browser.
const env = parse(await readFile('.env.local'))
const origin = 'http://kaubamaja.localhost:5180'
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, ...env, PORT: '5180' }, stdio: ['ignore', 'pipe', 'pipe'] })
let browser
try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Preview server exited') })])
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, extraHTTPHeaders: { 'x-forwarded-host': 'kaubamaja.poeruum.ee' } })
  await blockPreviewTelemetry(context)
  let view = '3d', campaign = 'off'
  await context.route('**/rest/v1/rpc/get_directory_presentation', route => route.fulfill({ json: { view, revision: 1 } }))
  await context.route('**/rest/v1/rpc/get_directory_campaign_v2', route => route.fulfill({ json: { theme: 'christmas', mode: campaign, startsAt: null, endsAt: null, revision: 1, serverNow: new Date().toISOString() } }))
  const page = await context.newPage(), errors = [], cspErrors = [], requests = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => requests.push(new URL(request.url()).pathname))
  page.on('console', message => { if (message.type() === 'error' && /Content Security|Refused to/.test(message.text())) cspErrors.push(message.text()) })
  const report = { errors, cspErrors }
  await mkdir('output/mall-web', { recursive: true })
  const ready = async () => {
    await page.locator('.directory-mall[data-state=ready]').waitFor({ timeout: 60000 })
    return page.frames().find(frame => frame.url().includes('/kaubamaja3d/atrium/'))
  }
  const pure = async (state = 'ready') => {
    const mall = page.locator('.directory-mall')
    if (state === 'error') assert.ok(await mall.getByRole('button', { name: 'Proovi uuesti' }).isVisible())
    else assert.equal(await mall.innerText(), '')
    assert.equal(await mall.locator('button').count(), state === 'error' ? 1 : 3)
    assert.equal(await mall.locator('nav, footer, input, a').count(), 0)
    assert.equal(await page.locator('main').count(), 1)
    assert.ok(await page.locator('.store-directory__nav').isVisible())
    assert.ok(await page.getByRole('searchbox', { name: 'Otsi poode ja tooteid' }).isVisible())
    assert.ok(await page.locator('.store-directory__card').count() > 0)
    assert.equal(await page.locator('.store-directory__footer').count(), 1)
    const bounds = await mall.boundingBox()
    const nav = await page.locator('.store-directory__nav').boundingBox()
    const stores = await page.locator('.store-directory__stores').boundingBox()
    assert.ok(Math.abs(bounds.x) < 1)
    assert.ok(Math.abs(bounds.width - await page.evaluate(() => innerWidth)) < 1)
    assert.ok(bounds.y >= nav.y + nav.height - 1)
    assert.ok(stores.y >= bounds.y + bounds.height - 1)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight > innerHeight && getComputedStyle(document.body).overflowY !== 'hidden'))
  }
  const visibility = async hidden => {
    await page.evaluate(value => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => value })
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value ? 'hidden' : 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
    await page.waitForTimeout(200)
  }
  const wake = async () => { await visibility(true); await visibility(false) }
  const response = await page.goto(origin)
  assert.match(response.headers()['content-security-policy'], /frame-src 'self'/)
  assert.equal(response.headers()['x-frame-options'], 'DENY')
  const sceneResponse = await context.request.get(`${origin}/kaubamaja3d/atrium/index.html`)
  assert.equal(sceneResponse.headers()['x-frame-options'], 'SAMEORIGIN')
  const frame = await ready()
  await pure()
  await frame.waitForFunction(() => window.__atrium.state.connected, undefined, { timeout: 15000 })
  const liveResponse = await context.request.get(`${origin}/api/mall/live`)
  const live = await liveResponse.json()
  assert.equal(live.state, 'live')
  assert.deepEqual(Object.keys(live).sort(), ['version', 'state', 'observedAt', 'hall', 'stores'].sort())
  report.actualLive = { state: live.state, hall: live.hall, stores: live.stores.length, bytes: JSON.stringify(live).length }
  report.samples = []
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(1000)
    report.samples.push(await frame.evaluate(() => ({ fps: window.__atrium.state.fps, representedVisitors: window.__atrium.state.representedVisitors, frameP95: window.__atrium.timing.p95 })))
  }
  await page.screenshot({ path: 'output/mall-web/live-theme-desktop.png' })
  report.directoryWithCleanLiveHero = true
  await page.locator('.directory-mall').focus()
  await page.keyboard.press('Space'); await page.waitForTimeout(200)
  const paused = await frame.evaluate(() => window.__atrium.state.renderedFrames)
  await page.waitForTimeout(700)
  assert.equal(await frame.evaluate(() => window.__atrium.state.renderedFrames), paused)
  await page.keyboard.press('Space'); await page.waitForTimeout(300)
  assert.ok(await frame.evaluate(() => window.__atrium.state.renderedFrames) > paused)
  report.keyboardPause = true
  await visibility(true)
  const hidden = await frame.evaluate(() => window.__atrium.state.renderedFrames)
  const polls = requests.filter(path => path === '/api/mall/live').length
  await page.waitForTimeout(11500)
  assert.equal(await frame.evaluate(() => window.__atrium.state.renderedFrames), hidden)
  assert.equal(requests.filter(path => path === '/api/mall/live').length, polls)
  await visibility(false)
  report.hiddenStopsRenderingAndPolling = true
  await page.keyboard.press('f')
  await page.waitForFunction(() => document.fullscreenElement !== null)
  await page.keyboard.press('f')
  await page.waitForFunction(() => document.fullscreenElement === null)
  report.keyboardFullscreen = true

  // The hero must not capture typing in the directory's search box.
  const search = page.getByRole('searchbox', { name: 'Otsi poode ja tooteid' })
  await search.fill('f')
  await search.press('ArrowRight')
  await search.press('Space'); await search.press('f')
  assert.equal(await search.inputValue(), 'f f')
  assert.equal(await page.evaluate(() => document.fullscreenElement), null)
  assert.equal(await frame.evaluate(() => window.__atrium.state.paused), false)
  await search.fill('')
  report.searchKeyboardUnaffected = true

  await page.locator('.store-directory__footer').scrollIntoViewIfNeeded()
  await frame.waitForFunction(() => !window.__atrium.state.active)
  const outside = await frame.evaluate(() => window.__atrium.state.renderedFrames)
  const outsidePolls = requests.filter(path => path === '/api/mall/live').length
  await page.waitForTimeout(11500)
  assert.equal(await frame.evaluate(() => window.__atrium.state.renderedFrames), outside)
  assert.equal(requests.filter(path => path === '/api/mall/live').length, outsidePolls)
  await page.evaluate(() => window.scrollTo(0, 0))
  await frame.waitForFunction(() => window.__atrium.state.active)
  report.scrolledOutStopsRenderingAndPolling = true

  // Inject only at this browser's HTTP boundary; no visits reach real analytics.
  let mock = { hall: 3, stores: [], state: 'live' }
  await context.route('**/api/mall/live', route => route.fulfill({ json: { version: 1, observedAt: new Date().toISOString(), ...mock } }))
  await wake()
  await frame.waitForFunction(() => window.__atrium.state.people === 3 && window.__atrium.state.representedVisitors === 3, undefined, { timeout: 25000 })
  const arrivals = await frame.evaluate(() => window.__atrium.actors)
  assert.ok(arrivals.every(actor => actor.id.startsWith('web-live:')))
  await pure()
  mock = { hall: 0, stores: [], state: 'live' }
  await wake()
  await frame.waitForFunction(() => window.__atrium.state.representedVisitors === 0 && window.__atrium.actors.every(actor => actor.departing), undefined, { timeout: 15000 })
  const departures = await frame.evaluate(() => window.__atrium.actors)
  assert.ok(departures.length > 0, 'Visitors must walk out instead of disappearing')
  report.liveArrivalsAndDepartures = { arrived: arrivals.length, walkingOut: departures.length }
  mock = { hall: 0, stores: [], state: 'unavailable' }
  await wake()
  await frame.waitForFunction(() => !window.__atrium.state.connected, undefined, { timeout: 15000 })
  await pure()
  assert.equal(await page.locator('.directory-mall').getAttribute('data-state'), 'ready')
  report.networkFailureKeepsCleanScene = true

  await context.unroute('**/api/mall/live')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await page.locator('.directory-mall[data-state=idle]').waitFor()
  assert.equal(await page.locator('.directory-mall iframe').count(), 0)
  await page.getByRole('button', { name: 'Käivita kaubamaja vaade' }).click()
  const mobile = await ready(); await pure()
  await mobile.waitForFunction(() => !window.__atrium.state.paused)
  await page.screenshot({ path: 'output/mall-web/live-theme-mobile.png' })
  report.mobileLayout = true; report.reducedMotion = true
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route('**/kaubamaja3d/atrium/mall*.js', route => route.abort())
  await page.reload()
  await page.locator('.directory-mall[data-state=error]').waitFor({ timeout: 60000 })
  await pure('error')
  report.rendererFailureOffersRetry = true
  await page.unroute('**/kaubamaja3d/atrium/mall*.js')
  view = 'standard'; requests.length = 0
  await page.goto(`${origin}/?mall=3d&theme=default`)
  await page.locator('.store-directory__stores').waitFor()
  assert.equal(await page.locator('.directory-mall').count(), 0)
  assert.ok(!requests.some(path => path.startsWith('/kaubamaja3d/')))
  report.productionIgnoresPublicOverride = true
  view = '3d'; campaign = 'on'
  await page.goto(origin); await page.locator('.christmas-world').waitFor()
  assert.equal(await page.locator('.directory-mall').count(), 0)
  report.campaignPrecedence = true
  assert.ok(!requests.some(path => /mall_display|\/api\/scene|\/api\/display|\/player\//.test(path)))
  if (env.MALL_LIVE_DISPLAY_TOKEN) {
    for (const name of await readdir('dist/assets')) {
      if (name.endsWith('.js')) assert.ok(!(await readFile(`dist/assets/${name}`, 'utf8')).includes(env.MALL_LIVE_DISPLAY_TOKEN), 'Read capability leaked into client bundle')
    }
    const hiddenFile = await context.request.get(`${origin}/.env.local`)
    assert.ok(!(await hiddenFile.text()).includes(env.MALL_LIVE_DISPLAY_TOKEN))
  }
  report.credentialsStayOnServer = true
  assert.equal(cspErrors.length, 0); assert.equal(errors.length, 0)
  await writeFile('output/mall-web/live-theme-verification.json', JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
} finally {
  await browser?.close()
  if (server.exitCode === null) { server.kill('SIGTERM'); await once(server, 'exit') }
}
