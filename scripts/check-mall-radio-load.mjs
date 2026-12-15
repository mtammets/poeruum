// Loopback-only synthetic load; never sends generated traffic to a live shop or Siirus.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { createMallRadioCache } from '../shared/mall-radio-cache.mjs'
import { createMallRadioService, serveMallRadio } from '../shared/mall-radio-server.mjs'
import { createMallRadioUsage } from '../shared/mall-radio-usage.mjs'
const track = '10000000-0000-4000-8000-000000000001', playback = '20000000-0000-4000-8000-000000000001'
if (process.argv.includes('--worker')) {
  const data = Buffer.alloc(512 * 1024, 17), version = createHash('sha256').update(data).digest('hex')
  let downloads = 0, probes = 0, reads = 0, peak = 0
  const sampler = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss) }, 20)
  const cache = createMallRadioCache({ stream: async (_id, req) => {
    const headers = { 'content-type': 'audio/mp4', 'content-length': String(data.length), 'x-siirus-broadcast-version': version }
    if (req.method === 'HEAD') { probes++; return new Response(null, { headers }) }
    downloads++; let offset = 0
    return new Response(new ReadableStream({ async pull(c) {
      await new Promise(resolve => setTimeout(resolve, 10)); req.signal.throwIfAborted()
      c.enqueue(data.subarray(offset, offset + 32768)); offset += 32768
      if (offset >= data.length) c.close()
    } }), { headers })
  } })
  const usage = createMallRadioUsage()
  const service = createMallRadioService({ cache, usage, read: async () => { reads++; return { version: 1, state: 'live',
    observedAt: new Date().toISOString(), trackId: track, playbackId: playback, position: 0, duration: 180, volume: 1 } } })
  const server = createServer((req, res) => void serveMallRadio(req, res, service).catch(() => { res.destroy() }))
  server.listen(0, '127.0.0.1'); await once(server, 'listening'); process.send({ port: server.address().port })
  let cpu = process.cpuUsage(), started = performance.now()
  process.on('message', async message => {
    if (message === 'stats') { const elapsed = performance.now() - started, delta = process.cpuUsage(cpu)
      process.send({ downloads, probes, reads, peakMiB: peak / 1024 ** 2, cpuPercentOneCore: (delta.user + delta.system) / (elapsed * 10), ...cache.diagnostics })
      cpu = process.cpuUsage(); started = performance.now(); peak = 0
    }
    if (message === 'close') { clearInterval(sampler); server.closeAllConnections(); server.close(); await service.close(); process.exit(0) }
  })
} else {
  const report = []
  const p95 = values => Math.round(values.sort((a,b) => a-b)[Math.floor(values.length * .95)] || 0)
  for (const audioShare of [1, .5]) for (const listeners of [100, 500, 1000]) {
    const worker = fork(fileURLToPath(import.meta.url), ['--worker'], { stdio: ['ignore','inherit','inherit','ipc'] })
    const [{ port }] = await once(worker, 'message'), base = `http://127.0.0.1:${port}`
    try {
      for (const phase of ['cold','warm']) {
        const state = [], first = []; let bytes = 0, errors = 0
        const started = performance.now()
        await Promise.all(Array.from({ length: listeners }, async (_, index) => {
          // Measure all listeners and a half-listening visitor mix. Stagger one second's arrivals.
          await new Promise(resolve => setTimeout(resolve, index / listeners * 1000))
          for (let poll = 0; poll < 3; poll++) {
            const before = performance.now(), response = await fetch(base + '/api/mall/radio')
            await response.arrayBuffer(); state.push(performance.now() - before); if (!response.ok) errors++
            if (poll === 0 && index % (1 / audioShare) === 0) {
              const audioStarted = performance.now(), audio = await fetch(base + '/api/mall/radio/audio/' + track)
              if (!audio.ok) errors++
              let initial = true
              for await (const chunk of audio.body) { if (initial) first.push(performance.now() - audioStarted); initial = false; bytes += chunk.length }
            }
            await new Promise(resolve => setTimeout(resolve, 1000))
          }
        }))
        worker.send('stats'); const [stats] = await once(worker, 'message')
        const row = { viewers: listeners, audioListeners: listeners * audioShare, phase, seconds: (performance.now()-started)/1000,
          stateP95Ms: p95(state), audioFirstByteP95Ms: p95(first), listenerBytes: bytes, errors, ...stats }
        report.push(row); console.log(JSON.stringify(row))
        assert.equal(errors, 0); assert.equal(stats.downloads, 1); assert.equal(stats.readers, 0)
        assert.equal(bytes, listeners * audioShare * 512 * 1024)
      }
    } finally { worker.send('close'); await once(worker, 'exit') }
  }
  await mkdir('output/mall-web', { recursive: true })
  await writeFile('output/mall-web/radio-load.json', JSON.stringify({ environment: 'Local loopback; synthetic bytes; separate server process. Not a Render capacity certification.', report }, null, 2))
}
