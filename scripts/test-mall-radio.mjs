import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import test from 'node:test'
import { createMallRadioService, publicRadioState, serveMallRadio } from '../shared/mall-radio-server.mjs'

const trackId = '10000000-0000-4000-8000-000000000001'
const playbackId = '10000000-0000-4000-8000-000000000002'
const now = Date.now()
const state = { version: 1, state: 'live', observedAt: new Date(now - 300).toISOString(), trackId, playbackId, position: 35, duration: 180, volume: 1 }

test('only public clock/media fields cross the source boundary; stale and malformed snapshots stop audio', () => {
  const projected = publicRadioState({ ...state, key: 'secret', command_id: 'private', audioUrl: 'https://private/' }, now)
  assert.deepEqual(Object.keys(projected).sort(), ['version', 'state', 'observedAt', 'serverNow', 'trackId', 'playbackId', 'position', 'duration', 'volume', 'media', 'next', 'crossfade', 'overlay'].sort())
  for (const bad of [{ ...state, volume: Infinity }, { ...state, trackId: '../private' }, { ...state, position: -1 }, { ...state, observedAt: new Date(now - 16000).toISOString() }]) {
    assert.equal(publicRadioState(bad, now).state, 'unavailable')
  }
})

test('1000 listeners share one read; a lost poll keeps fresh audio and the original deadline closes stale access', async () => {
  let time = now, reads = 0, fail = false
  const service = createMallRadioService({ now: () => time, read: async () => { reads++; if (fail) throw Error('private secret'); return state },
    stream: async () => new Response('audio', { headers: { 'Content-Type': 'audio/mp4' } }) })
  await Promise.all(Array.from({ length: 1000 }, () => service.get()))
  assert.equal(reads, 1)
  assert.equal((await service.audio(trackId, {})).status, 200)
  time += 1100; fail = true
  assert.equal((await service.get()).state, 'live')
  time += 15000
  assert.equal((await service.get()).state, 'unavailable')
  assert.equal((await service.audio(trackId, {})).status, 403)
})

test('assigned programme clips and crossfades cross the boundary without private URLs or metadata', async () => {
  const clip = 'a'.repeat(64), intro = 'b'.repeat(64), overlay = 'c'.repeat(64)
  const input = { ...state, trackId: null, media: { id: clip, kind: 'announcement', name: 'private', intro: { id: intro, duration: 2.6, path: 'private' } },
    next: { id: trackId, kind: 'music' }, crossfade: { fromPlaybackId: playbackId, duration: 5, start: .1 },
    overlay: { media: { id: overlay, kind: 'announcement' }, playbackId, position: 1, duration: 6, duckMusic: true } }
  const result = publicRadioState(input, now)
  assert.equal(result.state, 'live'); assert.equal(result.media.id, clip)
  assert.ok(!JSON.stringify(result).includes('private'))
  assert.equal(result.crossfade.duration, 5)
  assert.equal(publicRadioState({ ...input, state: 'buffering' }, now).state, 'buffering')
  const service = createMallRadioService({ now: () => now, read: async () => input, stream: async () => new Response('audio') })
  for (const id of [clip, intro, overlay, trackId]) assert.equal((await service.audio(id, {})).status, 200)
  assert.equal((await service.audio('d'.repeat(64), {})).status, 403)
})

test('HTTP audio preserves byte ranges and HEAD, strips source credentials, and cannot issue controls', async () => {
  const received = []
  const service = createMallRadioService({ now: () => now, read: async () => state,
    stream: async (id, request) => {
      received.push({ id, method: request.method, headers: request.headers })
      return new Response(request.method === 'HEAD' ? null : Uint8Array.of(12, 34), { status: 206,
        headers: { 'Content-Type': 'audio/mp4', 'Content-Length': '2', 'Content-Range': 'bytes 0-1/500',
          'Accept-Ranges': 'bytes', Authorization: 'secret', 'Set-Cookie': 'private=value' } })
    } })
  const server = createServer((req, res) => { void serveMallRadio(req, res, service) })
  server.listen(0, '127.0.0.1'); await once(server, 'listening')
  const origin = `http://127.0.0.1:${server.address().port}/api/mall/radio`
  try {
    assert.equal((await (await fetch(origin)).json()).state, 'live')
    const response = await fetch(`${origin}/audio/${trackId}`, { headers: { Range: 'bytes=0-1', Cookie: 'do-not-forward', Authorization: 'do-not-forward' } })
    assert.equal(response.status, 206); assert.equal(response.headers.get('content-range'), 'bytes 0-1/500')
    assert.equal(response.headers.get('authorization'), null); assert.equal(response.headers.get('set-cookie'), null)
    assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [12, 34])
    assert.deepEqual(received[0], { id: trackId, method: 'GET', headers: { range: 'bytes=0-1' } })
    const head = await fetch(`${origin}/audio/${trackId}`, { method: 'HEAD', headers: { Range: 'bytes=0-1' } })
    assert.equal(head.status, 206); assert.equal((await head.arrayBuffer()).byteLength, 0)
    assert.equal((await fetch(origin, { method: 'POST' })).status, 405)
    assert.equal((await fetch(`${origin}/audio/${playbackId}`)).status, 403)
    assert.equal((await fetch(`${origin}/audio/invalid`)).status, 404)
  } finally { server.close(); server.closeAllConnections(); await once(server, 'close') }
})

test('manual web shutdown revokes recently allowed bytes without changing the source', async () => {
  const usage = { enabled: true }; let reads = 0
  const service = createMallRadioService({ usage, now: () => now, read: async () => { reads++; return state }, stream: async () => new Response('audio') })
  assert.equal((await service.audio(trackId, {})).status, 200)
  usage.enabled = false
  assert.equal((await service.audio(trackId, {})).status, 403)
  assert.equal((await service.get()).state, 'unavailable'); assert.equal(reads, 1)
  usage.enabled = true
  assert.equal((await service.audio(trackId, {})).status, 200)
})

test('disconnect stops a slow HTTP audio stream within one second', async () => {
  let bytes = 0, cancelled = false
  const service = createMallRadioService({ now: () => now, read: async () => state, stream: async (_id, req) => {
    return new Response(new ReadableStream({ async pull(c) {
      await new Promise(resolve => setTimeout(resolve, 20))
      if (req.signal.aborted) { cancelled = true; c.error(Error('Aborted')); return }
      bytes += 4096; c.enqueue(new Uint8Array(4096))
    }, cancel() { cancelled = true } }), { headers: { 'content-type': 'audio/mp4' } })
  } })
  const server = createServer((req, res) => void serveMallRadio(req, res, service)); server.listen(0, '127.0.0.1'); await once(server, 'listening')
  try {
    const controller = new AbortController(), response = await fetch(`http://127.0.0.1:${server.address().port}/api/mall/radio/audio/${trackId}`, { signal: controller.signal })
    await response.body.getReader().read(); controller.abort()
    await new Promise(resolve => setTimeout(resolve, 1000)); const settled = bytes
    await new Promise(resolve => setTimeout(resolve, 120)); assert.equal(bytes, settled); assert.ok(cancelled)
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await service.close() }
})
