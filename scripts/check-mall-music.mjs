/* global window, document */
import assert from 'node:assert/strict'
import { chromium, webkit } from '@playwright/test'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'

// Test the real player and recordings without 3D GPU load or production services.
const output = 'output/mall-music'
const soak = process.argv.includes('--soak')
await mkdir(output, { recursive: true })
const server = await createServer({ configFile: false, logLevel: 'error', server: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'music-check', configureServer(server) {
    server.middlewares.use('/__music', (req, res) => {
      res.setHeader('content-type', 'text/html')
      res.end(`<!doctype html><button id="sound">Heli</button><audio></audio><script type="module">
        import {DirectoryMallMusic} from '/src/lib/directoryMallMusic.ts';
        window.events=[];window.player=new DirectoryMallMusic(document.querySelector('audio'),(enabled,status)=>{window.state={enabled,status};window.events.push({at:Date.now(),enabled,status});});
        window.player.setVisible(true);document.querySelector('button').onclick=()=>window.player.toggle();
      </script>`)
    })
  } }] })
await server.listen()
const origin = `http://127.0.0.1:${server.httpServer.address().port}`
const reports = []
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch({ headless: true, ...(engine === chromium ? { channel: 'chrome' } : {}) })
    const context = await browser.newContext()
    const page = await context.newPage(), requests = [], errors = []
    page.setDefaultTimeout(20000)
    page.on('request', request => requests.push(request.url()))
    page.on('pageerror', error => errors.push(error.message))
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    try {
      await page.goto(origin + '/__music')
      await page.waitForFunction(() => !!window.player)
      assert.equal(requests.filter(url => url.includes('/audio/kaubamaja/')).length, 0, 'No music download before consent')
      await page.locator('#sound').click()
      await page.waitForFunction(() => window.state.status === 'playing' && document.querySelector('audio').currentTime > .5)
      await page.waitForFunction(() => window.player.cache.size === 2 && [...window.player.cache.values()].every(entry => entry.url), null, { timeout: 30000 })
      const progress = []
      if (soak && engine === chromium) {
        let previous = 0, transitions = 0
        for (let second = 0; second < 420; second += 5) {
          const sample = await page.evaluate(() => ({ index: window.player.index, status: window.state.status, time: document.querySelector('audio').currentTime }))
          progress.push(sample)
          assert.notEqual(sample.status, 'error')
          if (sample.index !== previous) { transitions++; previous = sample.index }
          if (second % 60 === 0) console.log(JSON.stringify({ browser: 'chromium', naturalPlaybackSeconds: second, ...sample }))
          if (transitions >= 2 && sample.time > 2) break
          await page.waitForTimeout(5000)
        }
        assert.ok(transitions >= 2, 'Both complete recordings must play and loop without seeking')
      }
      const time = await page.evaluate(() => document.querySelector('audio').currentTime)
      await page.locator('#sound').click()
      assert.equal(await page.evaluate(() => document.querySelector('audio').paused), true)
      await page.waitForTimeout(600)
      const paused = await page.evaluate(() => document.querySelector('audio').currentTime)
      assert.ok(Math.abs(paused - time) < 1)
      await page.locator('#sound').click()
      await page.waitForFunction(t => document.querySelector('audio').currentTime > t + .3, paused)
      await page.evaluate(() => window.player.setVisible(false))
      assert.equal(await page.evaluate(() => document.querySelector('audio').paused), true)
      await page.evaluate(() => window.player.setVisible(true))
      await page.waitForFunction(() => window.state.status === 'playing')
      // The completed files continue looping when every HTTP request fails.
      await context.route('**/audio/kaubamaja/**', route => route.abort('internetdisconnected'))
      for (const next of [1, 0, 1, 0]) {
        await page.evaluate(() => { const audio = document.querySelector('audio'); audio.currentTime = audio.duration - .3 })
        await page.waitForFunction(index => window.player.index === index && window.state.status === 'playing' && document.querySelector('audio').currentTime > .3, next)
      }
      // Keep playing beyond the old 15-second freshness deadline.
      await page.waitForTimeout(17000)
      assert.equal(await page.evaluate(() => window.state.status), 'playing')
      assert.ok(await page.evaluate(() => document.querySelector('audio').currentTime > 15))
      assert.equal(requests.filter(url => /siirus|\/api\/mall\/radio/.test(url)).length, 0)
      assert.deepEqual(errors, [])
      const events = await page.evaluate(() => window.events)
      await page.evaluate(() => window.player.dispose())
      assert.equal(await page.evaluate(() => document.querySelector('audio').getAttribute('src')), null)
      reports.push({ browser: engine.name(), loopTransitions: 4, pauseResume: true, visibilityResume: true, cachedPlaybackWithoutNetwork: true, naturalPlayback: progress, events })
      console.log(JSON.stringify({ browser: engine.name(), passed: true }))
    } finally { await browser.close() }
  }
} finally {
  await server.close()
  await writeFile(output + (soak ? '/browser-soak.json' : '/browser-check.json'), JSON.stringify(reports, null, 2))
}
