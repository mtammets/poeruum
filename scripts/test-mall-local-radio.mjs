import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { createLocalMusicClient, createLocalPlaylistClock, withLocalPreviewRadio } from '../shared/mall-local-radio-server.mjs'

const tracks = Array.from({ length: 3 }, () => ({ id: randomUUID(), duration: 30 }))
const programme = (songs = tracks, options = {}) => ({ tracks: songs, options: { shuffle: false, repeat: true, crossfadeSeconds: 5, ...options } })

test('local clock joins mid-song, overlaps the next song and repeats with distinct playback occurrences', () => {
  let time = Date.now()
  const clock = createLocalPlaylistClock({ now: () => time })
  clock.update(programme())
  const first = clock.read()
  time += 14000; assert.equal(clock.read().position, 14)
  time += 12000; const second = clock.read()
  assert.equal(second.trackId, tracks[1].id); assert.equal(second.position, 1)
  assert.deepEqual(second.crossfade, { fromPlaybackId: first.playbackId, duration: 5, start: 0 })
  time += 6000; assert.equal(clock.read().crossfade, null)
  time += 44000; const repeated = clock.read()
  assert.equal(repeated.trackId, tracks[0].id); assert.equal(repeated.position, 1)
  assert.notEqual(repeated.playbackId, first.playbackId)
})

test('playlist edits keep the current song, remove revoked songs immediately and stop an empty programme', () => {
  let time = Date.now()
  const clock = createLocalPlaylistClock({ now: () => time })
  clock.update(programme(tracks.slice(0, 2))); const original = clock.read()
  time += 8000; clock.update(programme(tracks))
  assert.equal(clock.read().playbackId, original.playbackId); assert.equal(clock.read().position, 8)
  clock.update(programme(tracks.slice(1)))
  assert.equal(clock.read().trackId, tracks[1].id); assert.equal(clock.read().position, 0)
  clock.update(programme([])); assert.equal(clock.read(), null)
  clock.update(programme([tracks[2]])); assert.equal(clock.read().trackId, tracks[2].id)
})

test('shuffle plays each song once per cycle and avoids an immediate repeat across cycles', () => {
  let time = Date.now()
  const clock = createLocalPlaylistClock({ now: () => time, random: () => 0 })
  clock.update(programme(tracks, { shuffle: true, crossfadeSeconds: 0 }))
  const heard = []
  for (let i = 0; i < 9; i++) { heard.push(clock.read().trackId); time += 30000 }
  for (let i = 0; i < 9; i += 3) assert.equal(new Set(heard.slice(i, i + 3)).size, 3)
  for (let i = 1; i < heard.length; i++) assert.notEqual(heard[i], heard[i - 1])
})

test('repeat off ends at the song boundary; adding a new song resumes from its beginning', () => {
  let time = Date.now()
  const clock = createLocalPlaylistClock({ now: () => time })
  clock.update(programme([tracks[0]], { repeat: false }))
  time += 31000
  assert.equal(clock.read().state, 'paused'); assert.equal(clock.read().position, 30)
  time += 90000; clock.update(programme(tracks.slice(0, 2), { repeat: false }))
  assert.equal(clock.read().trackId, tracks[1].id); assert.equal(clock.read().position, 0)
})

function upstream() {
  return { state: { state: 'unavailable' }, usage: { enabled: true },
    async get() { return this.state }, async audio() { return new Response('primary') }, async close() {} }
}
function managerRequest() {
  const calls = []
  const request = async (url, options) => {
    const path = url.pathname; calls.push({ path, ...options })
    if (path.endsWith('/session')) return new Response('{}', { headers: { 'Set-Cookie': `poeruum_music=${'a'.repeat(64)}; HttpOnly` } })
    if (path.endsWith('/radio')) return Response.json(programme())
    return new Response('local', { headers: { 'Content-Type': 'audio/mp4' } })
  }
  return { request, calls }
}

test('offline Pi enables the local playlist without downloading audio; live and paused Pi always take priority', async () => {
  const primary = upstream(), { request, calls } = managerRequest()
  const service = withLocalPreviewRadio(primary, { MALL_RADIO_LOCAL_PREVIEW_URL: 'http://127.0.0.1:4179' }, { request })
  const state = await service.get(); assert.equal(state.state, 'live')
  assert.ok(calls.every(call => !call.path.endsWith('/audio')))
  assert.equal((await service.audio(randomUUID(), {})).status, 403)
  assert.equal(await (await service.audio(state.trackId, {})).text(), 'local')
  for (const status of ['live', 'paused', 'buffering']) {
    primary.state = { state: status, trackId: randomUUID() }
    assert.deepEqual(await service.get(), primary.state)
    assert.equal(await (await service.audio(primary.state.trackId, {})).text(), 'primary')
  }
})

test('explicit radio shutdown and non-loopback configuration never activate local playback', async () => {
  for (const url of ['', 'https://127.0.0.1:4179', 'http://example.com', 'http://127.0.0.1:4179/path', 'http://user@localhost:4179', 'http://localhost:4179/?key=x']) {
    const primary = upstream()
    assert.equal(withLocalPreviewRadio(primary, { MALL_RADIO_LOCAL_PREVIEW_URL: url }), primary)
  }
  for (const disabled of ['env', 'usage']) {
    const primary = upstream(), { request, calls } = managerRequest()
    if (disabled === 'usage') primary.usage.enabled = false
    const service = withLocalPreviewRadio(primary, { MALL_RADIO_LOCAL_PREVIEW_URL: 'http://127.0.0.1:4179', MALL_RADIO_ENABLED: disabled === 'env' ? 'false' : 'true' }, { request })
    assert.equal((await service.get()).state, 'unavailable'); assert.equal(calls.length, 0)
  }
})

test('local manager outage expires the preview clock and closes audio access', async () => {
  let time = Date.now(), fail = false
  const primary = upstream(), manager = managerRequest()
  const request = (...args) => { if (fail) throw Error('offline'); return manager.request(...args) }
  const service = withLocalPreviewRadio(primary, { MALL_RADIO_LOCAL_PREVIEW_URL: 'http://127.0.0.1:4179' }, { request, now: () => time })
  const state = await service.get(); fail = true; time += 6000
  assert.equal((await service.get()).state, 'live')
  time += 16000
  assert.equal((await service.get()).state, 'unavailable')
  assert.equal((await service.audio(state.trackId, {})).status, 403)
})

test('manager restart renews the private cookie and forwards only read-only range requests', async () => {
  let sessions = 0, reads = 0
  const request = async (url, options) => {
    assert.equal(options.redirect, 'error')
    if (url.pathname.endsWith('/session')) {
      sessions++; return new Response('{}', { headers: { 'Set-Cookie': `poeruum_music=${String(sessions).repeat(64)}; HttpOnly` } })
    }
    reads++
    assert.deepEqual(Object.keys(options.headers).sort(), ['cookie', 'range'])
    assert.equal(options.headers.range, 'bytes=0-1')
    if (reads === 1) return new Response(null, { status: 401 })
    assert.equal(options.headers.cookie, `poeruum_music=${'2'.repeat(64)}`)
    return new Response(null, { status: 206 })
  }
  const client = createLocalMusicClient('http://127.0.0.1:4179', { request })
  const response = await client(`/tracks/${tracks[0].id}/audio`, { method: 'HEAD', headers: { range: 'bytes=0-1', authorization: 'discard', cookie: 'discard' } })
  assert.equal(response.status, 206); assert.equal(sessions, 2)
  await assert.rejects(client('/radio', { method: 'DELETE' }))
  await assert.rejects(client('/../../secret'))
})
