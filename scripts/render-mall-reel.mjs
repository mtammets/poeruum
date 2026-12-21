/* global window, location */
// Requires a local mall preview for the first public-catalogue snapshot.
// node scripts/render-mall-reel.mjs [--preview] [--refresh-catalog]
import { chromium } from '@playwright/test'
import { createServer } from 'node:http'
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { blockPreviewTelemetry } from './lib/block-preview-telemetry.mjs'
import { REEL } from './visuals/mall-reel.mjs'

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)))
const out = path.join(root, REEL.output)
const preview = process.argv.includes('--preview')
const draft = process.argv.includes('--draft')
const origin = process.env.MALL_ORIGIN || 'http://kaubamaja.localhost:5177'
if (!['localhost', '127.0.0.1'].includes(new URL(origin).hostname) && !new URL(origin).hostname.endsWith('.localhost')) throw Error('Use a local development server')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
let server, encoder
const errors = [], report = { version: 2, ...REEL, preview,draft,frames: 0, errors }
try {
  const catalogPath = path.join(out, 'catalog-snapshot.json')
  let snapshot
  try { if (!process.argv.includes('--refresh-catalog')) snapshot = JSON.parse(await readFile(catalogPath, 'utf8')) } catch { /* First export reads the public catalogue. */ }
  if (!snapshot && !process.argv.includes('--refresh-catalog')) {
    try { snapshot = JSON.parse(await readFile(path.join(root, 'output/kaubamaja-instagram/catalog-snapshot.json'), 'utf8')); await writeFile(catalogPath, JSON.stringify(snapshot, null, 2)) } catch { /* No earlier catalogue. */ }
  }
  if (!snapshot) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' })
    try {
      await blockPreviewTelemetry(context)
      await context.route('**/api/mall/live', route => route.fulfill({ json: { version: 1, state: 'unavailable', observedAt: null, hall: 0, stores: [] } }))
      await context.addInitScript(() => window.addEventListener('message', event => {
        if (event.origin === location.origin && event.data?.type === 'mall:catalog' && event.data.stores?.length) window.__reelCatalog = event.data
      }))
      await context.route('**/kaubamaja3d/atrium/mall.js*', route => route.fulfill({ contentType: 'text/javascript',
        body: "window.parent.postMessage({type:'mall:request-catalog'},location.origin);" }))
      const page = await context.newPage()
      await page.goto(`${origin}/?theme=default&mall=3d`, { waitUntil: 'domcontentloaded' })
      await page.locator('.directory-mall iframe').waitFor({ timeout: 60000 })
      const frame = await (await page.locator('.directory-mall iframe').elementHandle()).contentFrame()
      await frame.waitForURL('**/atrium/**', { timeout: 60000 })
      await frame.waitForFunction(() => window.__reelCatalog?.stores?.length > 1, null, { timeout: 60000 })
      const catalog = await frame.evaluate(() => window.__reelCatalog)
      snapshot = { stores: catalog.stores, building: catalog.building || JSON.parse(await readFile(path.join(root, 'public/kaubamaja3d/atrium/building-plan.json'), 'utf8')),
        epoch: Date.parse('2026-12-20T18:00:00Z'), capturedAt: new Date().toISOString(), source: 'Public mall catalogue through the local development preview' }
      await writeFile(catalogPath, JSON.stringify(snapshot, null, 2))
      console.log(`Captured ${snapshot.stores.length} public shops.`)
    } finally { await context.close() }
  }
  server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname === '/mall-reel-catalog.json') { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(snapshot)); return }
      const relative = decodeURIComponent(url.pathname)
      const base = relative.startsWith('/scripts/visuals/') ? root : path.join(root, 'public')
      const filename = path.resolve(base, `.${relative}`)
      const allowedRoot = relative.startsWith('/scripts/visuals/') ? path.join(root, 'scripts/visuals') : path.join(root, 'public')
      if (!filename.startsWith(allowedRoot + path.sep)) { res.writeHead(403).end(); return }
      let body = await readFile(filename)
      if (relative.endsWith('/mall-facade-screen.js')) {
        // This response-only adapter exposes the detached video and disables its
        // wall-clock playback. The production file is never edited.
        let source = body.toString()
        if (!source.includes('function sync(){')) throw Error('Facade capture adapter needs updating')
        source = source.replace('function sync(){', `function sync(){\nif(globalThis.__MALL_REEL_EXPORT__){\nif(!loaded){loaded=true;video.preload='auto';video.src=source;video.load();(globalThis.__mallReelVideos??=[]).push(video);}\nreturn;\n}`)
        body = Buffer.from(source)
      }
      const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' }
      const headers = { 'Content-Type': types[path.extname(filename)] || 'application/octet-stream', 'Cache-Control': 'no-store' }
      const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
      if (range) {
        const start = Number(range[1]), end = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1
        if (start > end || start >= body.length) { res.writeHead(416, { 'Content-Range': `bytes */${body.length}` }).end(); return }
        res.writeHead(206, { ...headers, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${body.length}`, 'Content-Length': end - start + 1 }).end(body.subarray(start, end + 1))
      } else res.writeHead(200, { ...headers, 'Content-Length': body.length }).end(body)
    } catch { res.writeHead(404).end() }
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const context = await browser.newContext({ viewport: { width: REEL.width, height: REEL.height }, deviceScaleFactor: 1, serviceWorkers: 'block', reducedMotion: 'no-preference' })
  await context.addInitScript(seed => {
    window.__MALL_REEL_EXPORT__ = true
    let value = seed
    Math.random = () => { value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return value / 4294967296 }
  }, REEL.seed)
  const page = await context.newPage()
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message) })
  page.on('console', message => { if (message.type() === 'error' && /shader|WebGL|THREE/i.test(message.text())) errors.push(message.text()) })
  await page.goto(`http://127.0.0.1:${server.address().port}/scripts/visuals/mall-reel.html`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.__mallReel?.ready, null, { timeout: 180000 })
  report.scene = await page.evaluate(() => window.__mallReel.metadata)
  report.plan = await page.evaluate(() => window.__mallReel.plan)
  console.log(JSON.stringify({ edition: REEL.edition, images: report.scene.images, audio: REEL.audio }))
  await writeFile(path.join(out, 'storyboard.json'), JSON.stringify(report.plan, null, 2))
  report.flightClearance = await page.evaluate(() => window.__mallReel.inspectFlight())
  console.log(`Flight clearance: ${report.flightClearance.collisions.length} intersections`)
  if (!preview && report.flightClearance.collisions.length) throw Error('Camera route intersects the mall geometry')
  if (preview) {
    report.cutReview = []
    for (const clip of report.plan) {
      const duration = clip.end - clip.start, number = String(clip.index + 1).padStart(2, '0')
      const moments = clip.reviewTimes || (clip.overlay === 'logo' ? [0, .3, .65, 1.1, duration / 2, duration - 1 / REEL.fps]
        : [0, duration / 2, duration - 1 / REEL.fps])
      for (const [index, time] of moments.entries()) {
        const png = Buffer.from(await page.evaluate(t => window.__mallReel.render(t), clip.start + time), 'base64')
        const filename = `shot-${number}-${String(index + 1).padStart(2, '0')}.png`
        await writeFile(path.join(out, filename), png)
        if (time === duration / 2) await writeFile(path.join(out, `preview-${number}.png`), png)
        if (index === 0) await writeFile(path.join(out, `cut-${number}-in.png`), png)
        if (index === moments.length - 1) await writeFile(path.join(out, `cut-${number}-out.png`), png)
        report.cutReview.push({ clip: clip.name, seconds: clip.start + time, filename,
          ...await page.evaluate(() => window.__mallReel.observe()) })
        report.frames++
      }
      console.log(`Preview ${number}: ${clip.name}; entry, midpoint and exit`)
    }
  } else {
    report.activityReview = []
    const output = path.join(out, draft?'poeruum-kaubamaja-animatic.mp4':'poeruum-kaubamaja-picture.mp4')
    encoder = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-vcodec', 'png', '-framerate', String(REEL.fps), '-i', 'pipe:0',
      '-an', '-vf', 'scale=1080:1920:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', draft?'fast':'slow', '-crf', draft?'22':'17',
      '-profile:v', 'high', '-level:v', '4.1', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', output], { stdio: ['pipe', 'inherit', 'inherit'] })
    const complete = once(encoder, 'close'); encoder.stdin.on('error', error => errors.push(error.message))
    for (let frame = 0; frame < REEL.seconds * REEL.fps; frame++) {
      const png = await page.evaluate(({ seconds, samples }) => window.__mallReel.render(seconds, samples),
        { seconds: frame / REEL.fps, samples: draft?1:REEL.shutterSamples || 1 })
      const buffer = Buffer.from(png, 'base64')
      if (!encoder.stdin.write(buffer)) await once(encoder.stdin, 'drain')
      if (report.plan.some(clip => frame === Math.round((clip.start + clip.end) / 2 * REEL.fps))) await writeFile(path.join(out, `frame-${String(frame).padStart(4, '0')}.png`), buffer)
      if (frame === Math.round(REEL.coverSecond * REEL.fps)) await writeFile(path.join(out, 'poeruum-kaubamaja-cover.png'), buffer)
      if (frame % 15 === 0) report.activityReview.push({ frame, seconds: frame / REEL.fps,
        ...await page.evaluate(() => window.__mallReel.observe()) })
      report.frames++
      if (frame % 30 === 0) console.log(`Rendered ${frame}/${REEL.seconds * REEL.fps} frames`)
    }
    encoder.stdin.end()
    const [exit] = await complete
    if (exit !== 0) throw Error(`Video encoder exited ${exit}`)
    report.picture = { path: output, bytes: (await stat(output)).size }
    console.log(`Picture master ready: ${output}`)
  }
  if (errors.length) throw Error(errors.join('\n'))
  report.passed = true
} catch (error) { report.failure = error.message; throw error }
finally {
  await writeFile(path.join(out, preview?'preview-report.json':draft?'draft-report.json':'render-report.json'), JSON.stringify(report, null, 2))
  encoder?.kill(); await browser.close()
  if (server) await new Promise(resolve => server.close(resolve))
}
