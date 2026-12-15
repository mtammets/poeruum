/* global document, window */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, webkit, devices } from '@playwright/test'

const origin = 'http://kaubamaja.localhost:5177'
const ids = ['10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000003', 'a'.repeat(64), 'b'.repeat(64), 'c'.repeat(64)]
const occurrence = n => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`
function tone(seconds, hz) {
  const rate = 16000, frames = Math.round(seconds * rate), bytes = Buffer.alloc(44 + frames * 2)
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(rate, 24); bytes.writeUInt32LE(rate * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34)
  bytes.write('data', 36); bytes.writeUInt32LE(frames * 2, 40)
  for (let i = 0; i < frames; i++) bytes.writeInt16LE(Math.round(Math.sin(i / rate * hz * Math.PI * 2) * 5000), 44 + i * 2)
  return bytes
}
const files = new Map(ids.map((id, i) => [id, tone([18, 30, 30, 5, 2, 3][i], [440, 660, 550, 330, 220, 880][i])]))
const report = []
await mkdir('output/mall-web', { recursive: true })
for (const profile of [
  { name: 'chrome', engine: chromium, launch: { channel: 'chrome' }, context: {} },
  { name: 'iphone-webkit', engine: webkit, launch: {}, context: { ...devices['iPhone 13'] } },
  { name: 'ipad-webkit', engine: webkit, launch: {}, context: { ...devices['iPad Pro 11'] } },
]) {
  const browser = await profile.engine.launch({ ...profile.launch, headless: true })
  const context = await browser.newContext(profile.context), page = await context.newPage(), errors = []
  const music = i => ({ id: ids[i], kind: 'music' })
  let entered = Date.now(), basePosition = 3, failPolls = 0
  let source = { version: 1, state: 'live', playbackId: occurrence(1), trackId: ids[0], media: music(0), next: music(1), duration: 18, volume: 1 }
  const change = (patch, position = 0) => { source = { ...source, crossfade: null, overlay: null, next: null, ...patch }; basePosition = position; entered = Date.now() }
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/__radio-test', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta name="viewport" content="width=device-width"><button id="sound">Listen</button><audio></audio><script type="module">
    import {DirectoryMallRadio} from '/src/lib/directoryMallRadio.ts';
    const Native=window.AudioContext; window.__gains=[]; window.__events=[]; window.__contexts=[];
    window.AudioContext=class extends Native {constructor(...a){super(...a);window.__contexts.push(this)} createMediaElementSource(audio){const node=super.createMediaElementSource(audio),connect=node.connect.bind(node);node.connect=(output,...args)=>{window.__gains.push({audio,output});return connect(output,...args)};return node}};
    window.radio=new DirectoryMallRadio(document.querySelector('audio'),(enabled,available)=>{window.available=available;window.enabled=enabled});
    for(const audio of document.querySelectorAll('audio'))for(const event of ['play','pause','ended','seeking','error'])audio.addEventListener(event,()=>window.__events.push({event,slot:audio.dataset.radioSlot,time:audio.currentTime,src:audio.currentSrc.split('/').pop()}));
    document.querySelector('button').onclick=()=>window.radio.toggle();window.radio.setVisible(true);
  </script>` }))
  await page.route('**/api/mall/radio', route => {
    if (failPolls-- > 0) return route.fulfill({ status: 503, body: '' })
    const now = Date.now(), elapsed = source.state === 'live' ? (now - entered) / 1000 : 0
    return route.fulfill({ json: { ...source, observedAt: new Date(now).toISOString(), serverNow: new Date(now).toISOString(), position: basePosition + elapsed } })
  })
  await page.route('**/api/mall/radio/audio/*', route => {
    const id = route.request().url().split('/').pop(), bytes = files.get(id)
    return route.fulfill({ status: bytes ? 200 : 404, contentType: 'audio/wav', body: bytes ?? '' })
  })
  const snapshot = () => page.evaluate(() => [...document.querySelectorAll('audio')].map(a => ({ slot: a.dataset.radioSlot, active: a.dataset.radioActive === 'true', playing: !a.paused && !a.ended,
    time: a.currentTime, src: a.currentSrc.split('/').pop(), gain: window.__gains.find(g => g.audio === a)?.output.gain.value ?? 0 })))
  const press = () => profile.context.hasTouch ? page.locator('button').tap() : page.locator('button').click()
  try {
    await page.goto(origin + '/__radio-test'); await page.waitForFunction(() => window.available)
    await press(); await page.waitForFunction(() => [...document.querySelectorAll('audio')].some(a => !a.paused && !a.seeking && a.readyState >= 3 && a.currentTime > 2))
    await page.waitForTimeout(1000)
    assert.equal(await page.evaluate(id => [...document.querySelectorAll('audio')].some(a => a.currentSrc.endsWith(id)), ids[1]), false, 'Do not preload the next music more than ten seconds early')
    failPolls = 1
    let before = (await snapshot()).find(d => d.active).time
    let eventCount = await page.evaluate(() => window.__events.length)
    await page.waitForTimeout(1400)
    assert.ok((await snapshot()).find(d => d.active).time > before + .2, 'Buffered music must keep advancing')
    assert.ok(await page.evaluate(count => !window.__events.slice(count).some(e => ['pause', 'seeking'].includes(e.event) && e.slot === document.querySelector('audio[data-radio-active=true]').dataset.radioSlot), eventCount), 'A failed poll must not pause or seek the current song')
    change({ state: 'buffering' }, before + 1.4)
    before = (await snapshot()).find(d => d.active).time
    eventCount = await page.evaluate(() => window.__events.length)
    await page.waitForTimeout(1300)
    assert.ok((await snapshot()).find(d => d.active).time > before + .2, 'Source buffering must preserve the outgoing audio')
    assert.ok(await page.evaluate(count => !window.__events.slice(count).some(e => ['pause', 'seeking'].includes(e.event) && e.slot === document.querySelector('audio[data-radio-active=true]').dataset.radioSlot), eventCount), 'A buffering heartbeat must not interrupt the current song')
    change({ state: 'live', playbackId: occurrence(2), trackId: ids[1], media: music(1), crossfade: { fromPlaybackId: occurrence(1), duration: 5, start: 0 } })
    const mixes = []
    for (let i = 0; i < 10; i++) { await page.waitForTimeout(350); mixes.push(await snapshot()) }
    assert.ok(mixes.filter(rows => rows.filter(d => d.playing && d.gain > .05).length >= 2).length >= 3, 'Crossfade must actually play both songs with audible gains')
    change({ overlay: { media: { id: ids[5], kind: 'announcement' }, playbackId: occurrence(20), position: 0, duration: 3, duckMusic: true } }, 3.5)
    await page.waitForFunction(() => !document.querySelector('audio[data-radio-slot="2"]').paused)
    await page.waitForTimeout(3400)
    assert.ok((await snapshot()).find(d => d.active).playing, 'Music survives a tail overlay')
    change({ playbackId: occurrence(3), trackId: null, media: { id: ids[3], kind: 'announcement', intro: { id: ids[4], duration: 2 } }, duration: 7 })
    await page.waitForFunction(id => document.querySelector('audio[data-radio-active=true]').currentSrc.endsWith(id), ids[4])
    await page.waitForTimeout(1500)
    change({ playbackId: occurrence(4), trackId: ids[2], media: music(2), duration: 30 })
    await page.waitForFunction(() => document.querySelector('audio[data-radio-active=true]').currentSrc.startsWith('blob:'))
    assert.ok((await snapshot()).find(d => d.active).time < 1, 'The message body starts at its first word')
    await page.waitForTimeout(3700)
    assert.ok((await snapshot()).find(d => d.active).src !== ids[2], 'A newer music heartbeat must not cut off the message')
    await page.waitForFunction(id => document.querySelector('audio[data-radio-active=true]').currentSrc.endsWith(id), ids[2])
    const position = (await snapshot()).find(d => d.active).time
    change({ state: 'paused' }, position)
    await page.waitForFunction(() => [...document.querySelectorAll('audio')].every(a => a.paused))
    await page.waitForFunction(() => window.__contexts[0].state === 'suspended')
    change({ state: 'live' }, position)
    await page.waitForFunction(() => !document.querySelector('audio[data-radio-active=true]').paused)
    await press(); await page.waitForFunction(() => [...document.querySelectorAll('audio')].every(a => a.paused && !a.getAttribute('src')))
    await press(); await page.waitForFunction(() => !document.querySelector('audio[data-radio-active=true]').paused)
    assert.equal(await page.evaluate(() => window.__contexts.length), 1)
    assert.equal(await page.evaluate(() => window.__gains.length), 3)
    change({ playbackId: occurrence(5), trackId: ids[0], media: music(0), duration: 18 }, 17)
    await page.waitForFunction(id => { const a = document.querySelector('audio[data-radio-active=true]'); return a.currentSrc.endsWith(id) && a.ended }, ids[0])
    await page.waitForTimeout(2100)
    assert.ok((await snapshot()).find(d => d.active).time > 17.9, 'Repeated heartbeats must not restart an ended song')
    change({ playbackId: occurrence(6), trackId: ids[0], media: music(0), duration: 18 })
    await page.waitForFunction(id => { const a = document.querySelector('audio[data-radio-active=true]'); return a.currentSrc.endsWith(id) && !a.paused && a.currentTime < 3 }, ids[0])
    change({ playbackId: occurrence(7), next: { id: ids[3], kind: 'announcement' } }, 17)
    await page.waitForFunction(id => { const a = document.querySelector('audio[data-radio-active=true]'); return (a.currentSrc.startsWith('blob:') || a.currentSrc.endsWith(id)) && !a.paused }, ids[3])
    await page.waitForTimeout(1000)
    const cuedPosition = (await snapshot()).find(d => d.active).time
    change({ playbackId: occurrence(8), trackId: null, media: { id: ids[3], kind: 'announcement' }, duration: 5 }, cuedPosition)
    await page.waitForTimeout(1300)
    assert.ok((await snapshot()).find(d => d.active).time > cuedPosition, 'The confirmed next notice must not restart after its delayed heartbeat')
    change({ state: 'unavailable' })
    await page.waitForFunction(() => [...document.querySelectorAll('audio')].every(a => a.paused && !a.getAttribute('src')))
    assert.deepEqual(errors, [])
    report.push({ profile: profile.name, crossfadeSamples: mixes.filter(rows => rows.filter(d => d.playing && d.gain > .05).length >= 2).length,
      lostPollContinues: true, sourceBufferingContinues: true, fullNoticeAndIntro: true, overlay: true, pauseResumeMute: true, endedDoesNotReplay: true, newOccurrenceRestarts: true, noticeCueBridgesPolling: true, errors })
    console.log(JSON.stringify(report.at(-1)))
  } catch (error) {
    await writeFile(`output/mall-web/radio-failed-${profile.name}.json`, JSON.stringify({ error: String(error), state: await snapshot(), events: await page.evaluate(() => window.__events), errors }, null, 2))
    throw error
  } finally { await context.close(); await browser.close() }
}
await writeFile('output/mall-web/radio-transitions.json', JSON.stringify(report, null, 2))
