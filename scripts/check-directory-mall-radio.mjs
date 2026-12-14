/* global document, window, innerWidth, innerHeight */
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { request as httpRequest } from 'node:http'
import { createServer as httpsServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { parse } from 'dotenv'
import { chromium, webkit, devices } from '@playwright/test'

const env = parse(await readFile('.env.local'))
const origin = 'https://kaubamaja.localhost:5182'
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, ...env, PORT: '5180' }, stdio: ['ignore', 'pipe', 'pipe'] })
const report = { devices: [] }, browsers = []
let tls, certificateFolder
try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Preview exited') })])
  // Production CSP upgrades HTTP assets. Test it over HTTPS in WebKit too;
  // only this disposable local certificate bypasses the browser's trust store.
  certificateFolder = await mkdtemp(join(tmpdir(), 'mall-radio-test-'))
  const key = join(certificateFolder, 'key.pem'), cert = join(certificateFolder, 'cert.pem')
  await promisify(execFile)('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-keyout', key, '-out', cert, '-subj', '/CN=kaubamaja.localhost'])
  tls = httpsServer({ key: await readFile(key), cert: await readFile(cert) }, (req, res) => {
    const upstream = httpRequest({ hostname: '127.0.0.1', port: 5180, path: req.url, method: req.method,
      headers: { ...req.headers, 'x-forwarded-host': 'kaubamaja.poeruum.ee', 'x-forwarded-proto': 'https' } }, response => {
      res.writeHead(response.statusCode, response.headers); response.pipe(res)
    })
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end() })
    res.on('close', () => upstream.destroy()); req.pipe(upstream)
  })
  tls.listen(5182, '127.0.0.1'); await once(tls, 'listening')
  await mkdir('output/mall-web', { recursive: true })
  for (const profile of [
    { name: 'desktop-chrome', engine: chromium, launch: { channel: 'chrome' }, context: { viewport: { width: 1440, height: 1000 } } },
    { name: 'iphone-webkit', engine: webkit, launch: {}, context: { ...devices['iPhone 13'] }, fallback: 'missing' },
    { name: 'ipad-webkit', engine: webkit, launch: {}, context: { ...devices['iPad Pro 11'] }, fallback: 'rejected' },
  ]) {
    console.log(`Checking ${profile.name}`)
    const browser = await profile.engine.launch({ ...profile.launch, headless: true }); browsers.push(browser)
    const context = await browser.newContext({ ...profile.context, ignoreHTTPSErrors: true,
      extraHTTPHeaders: { 'x-forwarded-host': 'kaubamaja.poeruum.ee' } })
    await context.route('**/rest/v1/rpc/get_directory_presentation', route => route.fulfill({ json: { view: '3d', revision: 1 } }))
    await context.route('**/rest/v1/rpc/get_directory_campaign_v2', route => route.fulfill({ json: { theme: 'christmas', mode: 'off', revision: 1, startsAt: null, endsAt: null, serverNow: new Date().toISOString() } }))
    if (profile.fallback) await context.addInitScript(mode => {
      Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => mode !== 'missing' })
      if (mode === 'rejected') window.Element.prototype.requestFullscreen = () => Promise.reject(new Error('Unavailable on this device'))
    }, profile.fallback)
    const page = await context.newPage(), requests = [], errors = []
    page.setDefaultTimeout(30000)
    page.on('request', request => requests.push(new URL(request.url()).pathname))
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(origin)
    const mall = page.locator('.directory-mall'), sound = page.locator('.directory-mall__sound'), fullscreen = page.locator('.directory-mall__fullscreen')
    await page.locator('.directory-mall[data-state=ready]').waitFor({ timeout: 90000 })
    await page.waitForFunction(() => !document.querySelector('.directory-mall__sound').disabled, undefined, { timeout: 30000 })
    assert.equal(await mall.innerText(), '')
    assert.equal(requests.filter(path => path.startsWith('/api/mall/radio/audio/')).length, 0, 'No audio bytes before a deliberate gesture')
    assert.equal(await page.locator('audio').evaluate(audio => audio.paused && !audio.getAttribute('src')), true)
    const press = async control => profile.context.hasTouch ? control.tap({ position: { x: 25, y: 25 } }) : control.click({ position: { x: 25, y: 25 } })
    await press(sound)
    await page.waitForFunction(() => { const audio = document.querySelector('audio'); return !audio.paused && audio.readyState >= 2 && audio.currentTime > .1 }, undefined, { timeout: 45000 })
    const live = await (await context.request.get(`${origin}/api/mall/radio`)).json()
    const audio = await page.locator('audio').evaluate(audio => ({ src: audio.currentSrc, time: audio.currentTime, duration: audio.duration }))
    assert.equal(new URL(audio.src).origin, origin)
    const expected = live.position + Math.max(0, Date.parse(live.serverNow) - Date.parse(live.observedAt)) / 1000
    if (audio.src.endsWith(live.trackId)) assert.ok(Math.abs(audio.time - expected) < 3, 'Listener must join the current Siirus position')
    const range = await context.request.get(audio.src, { headers: { Range: 'bytes=0-1' } })
    assert.equal(range.status(), 206); assert.equal((await range.body()).length, 2)
    assert.match(range.headers()['content-type'], /^audio\//)
    await press(fullscreen)
    await page.locator('.directory-mall[data-fullscreen=true]').waitFor()
    const bounds = await mall.boundingBox(), viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))
    assert.ok(Math.abs(bounds.x) < 1 && Math.abs(bounds.y) < 1 && Math.abs(bounds.width - viewport.width) < 1 && Math.abs(bounds.height - viewport.height) < 1)
    assert.equal(await page.locator('audio').evaluate(audio => audio.paused), false)
    await page.waitForTimeout(1200)
    const after = await page.locator('audio').evaluate(audio => ({ src: audio.currentSrc, time: audio.currentTime }))
    if (audio.src === after.src) assert.ok(after.time > audio.time, 'Fullscreen must not restart or stop the radio')
    if (profile.fallback) {
      assert.equal(await mall.getAttribute('role'), 'dialog')
      await page.setViewportSize({ width: 844, height: 390 })
      await page.waitForTimeout(200)
      const landscape = await mall.boundingBox(), size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))
      assert.ok(Math.abs(landscape.width - size.width) < 1 && Math.abs(landscape.height - size.height) < 1)
      await page.keyboard.press('Tab')
      assert.ok(await mall.evaluate(root => root.contains(document.activeElement)))
    } else assert.equal(await page.evaluate(() => document.fullscreenElement?.className), 'directory-mall')
    await page.screenshot({ path: `output/mall-web/radio-${profile.name}.png` })
    await press(fullscreen)
    await page.waitForFunction(() => !document.querySelector('.directory-mall').hasAttribute('data-fullscreen'))
    assert.equal(await page.evaluate(() => document.body.style.overflow), '')
    await press(sound)
    await page.waitForFunction(() => document.querySelector('audio').paused)
    assert.equal(await mall.getAttribute('data-sound'), 'off')
    await press(sound)
    await page.waitForFunction(() => !document.querySelector('audio').paused)
    await page.locator('.store-directory__footer').scrollIntoViewIfNeeded()
    await page.waitForFunction(() => document.querySelector('audio').paused)
    const polls = requests.filter(path => path === '/api/mall/radio').length
    await page.waitForTimeout(2500)
    assert.equal(requests.filter(path => path === '/api/mall/radio').length, polls)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForFunction(() => !document.querySelector('audio').paused)
    await page.route('**/api/mall/radio', route => route.fulfill({ json: { ...live, state: 'paused', observedAt: new Date().toISOString(), serverNow: new Date().toISOString() } }))
    await page.waitForFunction(() => document.querySelector('audio').paused)
    await page.unroute('**/api/mall/radio')
    await page.waitForFunction(() => !document.querySelector('audio').paused)
    assert.ok(!requests.some(path => /\/player\/|mall_display|\/api\/scene/.test(path)))
    assert.deepEqual(errors, [])
    report.devices.push({ name: profile.name, tapAudio: true, followsSiirusClock: true, byteRange: true,
      fullscreen: profile.fallback || 'native', mute: true, offscreenStopsAudioAndPolling: true, sourcePause: true, errors })
    await context.close(); await browser.close()
  }
  for (const filename of await readdir('dist/assets')) {
    if (!filename.endsWith('.js')) continue
    const text = await readFile(`dist/assets/${filename}`, 'utf8')
    assert.ok(!env.MALL_RADIO_SOURCE_KEY || !text.includes(env.MALL_RADIO_SOURCE_KEY), 'Server listening key must stay private')
    assert.ok(!env.MALL_LIVE_DISPLAY_TOKEN || !text.includes(env.MALL_LIVE_DISPLAY_TOKEN), 'Presence key must stay private')
  }
  report.serverKeysStayPrivate = true
  await writeFile('output/mall-web/radio-verification.json', JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
} finally {
  await Promise.allSettled(browsers.map(browser => browser.close()))
  if (tls) { tls.close(); tls.closeAllConnections(); await once(tls, 'close') }
  if (server.exitCode === null) { server.kill('SIGTERM'); await once(server, 'exit') }
  if (certificateFolder) await rm(certificateFolder, { recursive: true, force: true })
}
