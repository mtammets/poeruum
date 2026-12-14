/* global window */
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import ts from 'typescript'
import { chromium } from '@playwright/test'

// Render the real DSP with the browser's OfflineAudioContext. Test the audible
// result (reflections, distance, speaker bandwidth and mute), not mocked nodes.
const module = ts.transpileModule(await readFile('src/lib/mallRoomAudio.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  await page.route('http://room.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Room audio verification</title>' }))
  await page.route('http://room.test/audio.js', r => r.fulfill({ contentType: 'text/javascript', body: module }))
  await page.goto('http://room.test/')
  const result = await page.evaluate(async () => {
    const { createMallRoomGraph } = await import('/audio.js')
    async function render({ room = 'atrium', depth = 0, frequency = 0, muted = false, volume = 1 } = {}) {
      const rate = 24000, context = new window.OfflineAudioContext(2, rate * 4, rate)
      const graph = createMallRoomGraph(context)
      graph.setEnvironment({ room, depth }); graph.setVolume(volume); graph.setAudible(!muted)
      const buffer = context.createBuffer(1, rate * 2, rate), data = buffer.getChannelData(0)
      if (frequency) {
        for (let i = rate; i < rate * 1.5; i++) data[i] = .25 * Math.sin(2 * Math.PI * frequency * i / rate)
      } else data[rate] = .25
      const source = context.createBufferSource(); source.buffer = buffer; source.connect(graph.input); source.start()
      const output = await context.startRendering(), left = output.getChannelData(0), right = output.getChannelData(1)
      const energy = (start, end) => {
        let value = 0
        for (let i = Math.floor(start * rate); i < Math.floor(end * rate); i++) value += left[i] ** 2 + right[i] ** 2
        return value / ((end - start) * rate * 2)
      }
      let peak = 0, stereo = 0
      for (let i = 0; i < left.length; i++) { peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i])); stereo += (left[i] - right[i]) ** 2 }
      graph.dispose()
      return { peak, direct: energy(1, 1.06), reflections: energy(1.07, 1.5), tail: energy(1.5, 2), end: energy(3.5, 4), tone: energy(1.25, 1.5), stereo }
    }
    return {
      atrium: await render(), shop: await render({ room: 'shop' }), deepShop: await render({ room: 'shop', depth: 1 }),
      entrance: await render({ room: 'entrance' }), muted: await render({ muted: true }),
      bass: await render({ frequency: 100 }), presence: await render({ frequency: 1450 }), treble: await render({ frequency: 8000 }),
      halfVolume: await render({ frequency: 1450, volume: .5 }),
      zeroVolume: await render({ volume: 0 }),
    }
  })
  assert.ok(result.atrium.direct > 0 && result.atrium.reflections > 1e-10 && result.atrium.tail > 1e-12, 'A real reflection tail follows the source')
  assert.ok(result.atrium.stereo > 1e-8, 'Reflections have stereo width')
  assert.ok(result.atrium.end < result.atrium.tail * .01, 'Feedback decays instead of ringing indefinitely')
  assert.ok(result.deepShop.peak < result.shop.peak && result.shop.peak < result.entrance.peak && result.entrance.peak < result.atrium.peak, 'Distance and room occlusion reduce the music')
  assert.ok(result.bass.tone < result.presence.tone * .1 && result.treble.tone < result.presence.tone * .1, 'Music sounds like room speakers, with reduced bass and treble')
  assert.equal(result.muted.peak, 0, 'Mute silences the entire room, including reflections')
  assert.equal(result.zeroVolume.peak, 0, 'Joining Siirus at zero volume stays completely silent')
  assert.ok(Math.abs(result.halfVolume.tone / result.presence.tone - .25) < .02, 'Siirus volume applies once to the whole graph')
  assert.ok(Object.values(result).every(r => r.peak < 1), 'No output clips')
  await mkdir('output/mall-campaign', { recursive: true })
  await writeFile('output/mall-campaign/audio-response.json', JSON.stringify(result, null, 2))
  console.log('Room audio: real reflections, stereo, decay, occlusion, speaker filtering, Siirus volume and silence verified.')
} finally { await browser.close() }
