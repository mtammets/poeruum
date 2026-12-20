/* global window, document */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, webkit, devices } from '@playwright/test'
import { blockPreviewTelemetry } from './lib/block-preview-telemetry.mjs'

const origin = 'http://kaubamaja.localhost:5177'
const output = process.env.MALL_RADIO_OUTPUT || 'output/mall-local-radio'
const soak = process.argv.includes('--soak')
const phone = process.env.MALL_RADIO_BROWSER === 'webkit'
await mkdir(output, { recursive: true })
const browser = phone ? await webkit.launch({ headless: true })
  : await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--autoplay-policy=document-user-activation-required'] })
try {
  const context = await browser.newContext({ ...(phone ? devices['iPhone 13'] : { viewport: { width: 1440, height: 1000 } }), serviceWorkers: 'block' })
  await blockPreviewTelemetry(context)
  await context.addInitScript(() => {
    const Native = window.AudioContext
    window.__musicContexts = []
    window.AudioContext = class extends Native {
      constructor(options) { super(options); window.__musicContexts.push(this) }
    }
    const connect = window.AudioNode.prototype.connect
    window.AudioNode.prototype.connect = function (destination, ...args) {
      if (destination === this.context.destination) {
        window.__musicMeter = this.context.createAnalyser()
        connect.call(this, window.__musicMeter)
      }
      return connect.call(this, destination, ...args)
    }
  })
  const page = await context.newPage(), requests = [], errors = []
  page.on('request', request => requests.push(new URL(request.url()).pathname))
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${origin}/?theme=default&mall=3d`)
  await page.locator('.directory-mall[data-state=ready]').waitFor({ timeout: 90000 })
  const sound = page.locator('.directory-mall__sound')
  await page.waitForFunction(() => !document.querySelector('.directory-mall__sound')?.disabled, undefined, { timeout: 30000 })
  assert.equal(requests.filter(path => path.startsWith('/api/mall/radio/audio/')).length, 0)
  assert.equal(await page.evaluate(() => window.__musicContexts.length), 0)
  if (!phone) await page.locator('.directory-mall').hover()
  const toggle = () => phone ? sound.tap() : sound.click()
  await toggle()
  await page.waitForFunction(() => {
    const audio = document.querySelector('audio[data-radio-active=true]')
    return audio && !audio.paused && audio.readyState >= 2 && audio.currentTime > .1
  }, undefined, { timeout: 45000 })
  await page.waitForFunction(() => {
    if (window.__musicContexts[0]?.state !== 'running' || !window.__musicMeter) return false
    const values = new Float32Array(2048); window.__musicMeter.getFloatTimeDomainData(values)
    return values.some(value => Math.abs(value) > .000001)
  }, undefined, { timeout: 30000 })
  const before = await page.locator('audio[data-radio-active=true]').evaluate(audio => ({ src: audio.currentSrc, time: audio.currentTime, duration: audio.duration }))
  await page.waitForTimeout(1500)
  const after = await page.locator('audio[data-radio-active=true]').evaluate(audio => ({ src: audio.currentSrc, time: audio.currentTime }))
  if (before.src === after.src) assert.ok(after.time > before.time + .5)
  const source = await (await context.request.get(`${origin}/api/mall/radio`)).json()
  assert.equal(source.state, 'live')
  if (after.src.endsWith(source.trackId)) assert.ok(Math.abs(after.time - source.position) < 3)
  assert.equal(new URL(before.src).origin, origin)
  const range = await context.request.get(before.src, { headers: { Range: 'bytes=0-1' } })
  assert.equal(range.status(), 206); assert.equal((await range.body()).length, 2)
  await page.screenshot({ path: `${output}/playing.png` })
  await toggle()
  await page.waitForFunction(() => document.querySelector('audio[data-radio-active=true]').paused && window.__musicContexts[0]?.state === 'suspended')
  await toggle()
  await page.waitForFunction(() => !document.querySelector('audio[data-radio-active=true]').paused && window.__musicContexts[0]?.state === 'running')
  const heard = new Set([before.src]), samples = []
  if (soak) {
    const until = Date.now() + 190000
    while (Date.now() < until) {
      await delay(10000)
      await page.waitForFunction(() => {
        const audio = document.querySelector('audio[data-radio-active=true]')
        return audio && !audio.paused && audio.readyState >= 2 && !audio.error && window.__musicContexts[0]?.state === 'running'
      }, undefined, { timeout: 15000 })
      const sample = await page.locator('audio[data-radio-active=true]').evaluate(audio => ({ src: audio.currentSrc, time: audio.currentTime }))
      heard.add(sample.src); samples.push({ track: new URL(sample.src).pathname.split('/').pop(), time: sample.time })
      console.log(JSON.stringify({ sustainedSeconds: samples.length * 10, tracksHeard: heard.size }))
    }
    assert.ok(heard.size >= 2, 'Sustained playback must advance to another song')
  }
  assert.equal(await page.evaluate(() => window.__musicContexts.length), 1)
  assert.deepEqual(errors, [])
  await context.close()
  if (soak) {
    // Closing a listener used to leave a fetch body alive until its 60s timeout,
    // then crash the Node 24 music manager. Check beyond that former deadline.
    for (let i = 0; i < 7; i++) {
      await delay(10000)
      const response = await fetch(`${origin}/api/mall/radio`, { signal: AbortSignal.timeout(5000) })
      assert.equal(response.status, 200); assert.equal((await response.json()).state, 'live')
    }
  }
  const result = { at: new Date().toISOString(), passed: true, browser: phone ? 'WebKit, iPhone 13 profile' : 'Chrome, fresh incognito context',
    soundButtonEnabled: true, noAudioBeforeClick: true, decodedSignal: true,
    duration: before.duration, playbackAdvanced: true, rangeStatus: range.status(), muteAndResume: true,
    ...(soak ? { sustainedSeconds: 190, tracksHeard: heard.size, samples, aliveAfterListenerClosedSeconds: 70 } : {}), errors }
  await writeFile(`${output}/${soak ? 'sustained-verification' : 'verification'}.json`, JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result))
} finally { await browser.close() }
