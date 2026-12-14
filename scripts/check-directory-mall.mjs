/* global window, document, innerWidth */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { parse } from 'dotenv'
import { chromium } from '@playwright/test'

// Test the production server and its real CSP locally. Only the two new/read-only
// settings responses are substituted; the catalogue remains public read-only data.
const env = parse(await readFile('.env.local'))
const port = '5180'
const origin = `http://kaubamaja.localhost:${port}`
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, ...env, PORT: port }, stdio: ['ignore', 'pipe', 'pipe'] })
let browser
try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Preview server exited') })])
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, extraHTTPHeaders: { 'x-forwarded-host': 'kaubamaja.poeruum.ee' } })
  let view = '3d', campaign = 'off', theme = 'christmas'
  await context.route('**/rest/v1/rpc/get_directory_presentation', route => route.fulfill({ json: { view, revision: 1 } }))
  await context.route('**/rest/v1/rpc/get_directory_campaign_v2', route => route.fulfill({ json: { theme, mode: campaign, startsAt: null, endsAt: null, revision: 1, serverNow: new Date().toISOString() } }))
  const page = await context.newPage()
  const errors = [], requests = [], cspErrors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => requests.push(new URL(request.url()).pathname))
  page.on('console', message => { if (message.type() === 'error' && /Content Security|Refused to/.test(message.text())) cspErrors.push(message.text()) })
  const report = { errors, cspErrors }
  await mkdir('output/mall-web', { recursive: true })
  const ready = async () => {
    await page.locator('.directory-mall[data-state=ready]').waitFor({ timeout: 60000 })
    return page.frames().find(frame => frame.url().includes('/kaubamaja3d/atrium/'))
  }
  const response = await page.goto(origin)
  assert.match(response.headers()['content-security-policy'], /frame-src 'self'/)
  assert.equal(response.headers()['x-frame-options'], 'DENY')
  const frameResponse = await context.request.get(`${origin}/kaubamaja3d/atrium/index.html`)
  assert.equal(frameResponse.headers()['x-frame-options'], 'SAMEORIGIN')
  assert.match(frameResponse.headers()['content-security-policy'], /frame-ancestors 'self'/)
  assert.match(frameResponse.headers()['content-type'], /text\/html/)
  const frame = await ready()
  await page.waitForTimeout(3000)
  report.samples = []
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(1000)
    report.samples.push(await frame.evaluate(() => ({ ...window.__atrium.state, timing: window.__atrium.timing })))
  }
  await page.screenshot({ path: 'output/mall-web/desktop.png' })
  await page.getByRole('button', { name: 'Peata liikumine', exact: true }).click()
  await page.waitForTimeout(250)
  const paused = await frame.evaluate(() => window.__atrium.state.renderedFrames)
  await page.waitForTimeout(1000)
  assert.equal(await frame.evaluate(() => window.__atrium.state.renderedFrames), paused)
  await page.getByRole('button', { name: 'Jätka liikumist', exact: true }).click()
  await page.waitForTimeout(500)
  assert.ok(await frame.evaluate(() => window.__atrium.state.renderedFrames) > paused)
  report.pause = true
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(500)
  const offscreen = await frame.evaluate(() => window.__atrium.state.renderedFrames)
  await page.waitForTimeout(1000)
  assert.equal(await frame.evaluate(() => window.__atrium.state.renderedFrames), offscreen)
  report.offscreenStopsRendering = true
  await page.locator('.directory-mall').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Täisekraan', exact: true }).click()
  await page.locator('.directory-mall[data-fullscreen=true]').waitFor()
  await page.getByRole('button', { name: 'Välju täisekraanilt', exact: true }).click()
  report.fullscreen = true
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  const mobile = await ready()
  assert.ok(await mobile.evaluate(() => window.__atrium.state.paused))
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.screenshot({ path: 'output/mall-web/mobile.png' })
  report.mobileLayout = true
  report.reducedMotion = true
  await page.route('**/kaubamaja3d/atrium/mall.js', route => route.abort())
  await page.reload()
  await page.locator('.directory-mall[data-state=error]').waitFor({ timeout: 60000 })
  assert.ok(await page.locator('.store-directory__card-link').count() > 0)
  assert.equal(await page.locator('.directory-mall iframe').count(), 0)
  report.failureRetainsCatalogue = true
  await page.unroute('**/kaubamaja3d/atrium/mall.js')
  view = 'standard'
  requests.length = 0
  await page.goto(`${origin}/?mall=3d&theme=default`)
  await page.locator('.store-directory__stores').waitFor()
  await page.waitForTimeout(500)
  assert.equal(await page.locator('.directory-mall').count(), 0)
  assert.ok(!requests.some(path => path.startsWith('/kaubamaja3d/')))
  report.productionIgnoresPublicOverride = true
  view = '3d'; campaign = 'on'; theme = 'christmas'
  await page.goto(origin)
  await page.locator('.christmas-world').waitFor()
  assert.equal(await page.locator('.directory-mall').count(), 0)
  report.campaignPrecedence = true
  report.privateSceneRequests = requests.filter(path => /mall_display|\/api\/scene|\/api\/display|\/player\//.test(path))
  assert.equal(report.privateSceneRequests.length, 0)
  assert.equal(cspErrors.length, 0)
  assert.equal(errors.length, 0)
  await writeFile('output/mall-web/verification.json', JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ ...report, samples: report.samples.map(s => ({ fps: s.fps, frameP95: s.timing.p95, people: s.people, renderedFrames: s.renderedFrames })) }, null, 2))
} finally {
  await browser?.close()
  if (server.exitCode === null) { server.kill('SIGTERM'); await once(server, 'exit') }
}
