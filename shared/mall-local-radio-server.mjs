import { randomUUID } from 'node:crypto'
import { createMallRadioService } from './mall-radio-server.mjs'

const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)

// A development preview clock, independent of Pi telemetry. No playback commands
// or heartbeats are sent to Siirus, and the published server never imports this.
export function createLocalPlaylistClock({ now = Date.now, random = Math.random } = {}) {
  let tracks = [], options = {}, signature = '', current = null, remaining = [], nextCycle = null
  let played = new Set(), started = 0, playbackId = null, crossfade = null, finished = false
  const order = values => {
    const result = [...values]
    if (options.shuffle) for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]
    }
    return result
  }
  const next = () => {
    if (remaining.length) return remaining[0]
    if (!options.repeat || !tracks.length) return null
    if (!nextCycle) {
      nextCycle = order(tracks)
      if (nextCycle.length > 1 && nextCycle[0].id === current?.id) nextCycle.push(nextCycle.shift())
    }
    return nextCycle[0]
  }
  const begin = (at, fade = 0) => {
    if (!remaining.length && nextCycle) { remaining = nextCycle; nextCycle = null; played = new Set() }
    const previous = playbackId
    current = remaining.shift() ?? null; started = at; finished = false
    playbackId = current ? randomUUID() : null
    crossfade = fade && previous ? { fromPlaybackId: previous, duration: fade, start: 0 } : null
    if (current) played.add(current.id)
  }
  return {
    update(value) {
      if (!Array.isArray(value?.tracks) || value.tracks.length > 500) throw Error('Invalid local playlist')
      const seen = new Set()
      const clean = value.tracks.filter(track => uuid(track?.id) && Number.isFinite(track.duration)
        && track.duration > 0 && track.duration <= 86400 && !seen.has(track.id) && seen.add(track.id))
        .map(({ id, duration }) => ({ id, duration }))
      const settings = { shuffle: value.options?.shuffle === true, repeat: value.options?.repeat === true,
        crossfadeSeconds: Math.max(0, Math.min(10, Number(value.options?.crossfadeSeconds) || 0)) }
      const key = JSON.stringify([clean, settings])
      if (key === signature) return
      signature = key; tracks = clean; options = settings; nextCycle = null
      const retained = tracks.find(track => track.id === current?.id)
      if (!retained) {
        current = null; playbackId = null; played = new Set(); remaining = order(tracks); begin(now())
      } else {
        current = retained
        remaining = order(tracks.filter(track => !played.has(track.id)))
        if (finished && next()) begin(now())
      }
    },
    read() {
      const time = now()
      if (!current) return null
      // Reset a dormant preview rather than advancing unbounded cycles after sleep.
      if (time < started || time - started > 86400000) { started = time; playbackId = randomUUID(); crossfade = null }
      let transitions = 0
      while (current && !finished) {
        const upcoming = next()
        const fade = upcoming ? Math.min(options.crossfadeSeconds, current.duration / 2, upcoming.duration / 2) : 0
        const boundary = started + (current.duration - fade) * 1000
        if (time < boundary) break
        if (!upcoming) { finished = true; break }
        begin(boundary, fade)
        if (++transitions >= 1000) { started = time; crossfade = null; break }
      }
      const position = finished ? current.duration : Math.max(0, (time - started) / 1000)
      const upcoming = next()
      return { version: 1, state: finished ? 'paused' : 'live', observedAt: new Date(time).toISOString(),
        playbackId, trackId: current.id, media: { id: current.id, kind: 'music' },
        next: upcoming ? { id: upcoming.id, kind: 'music' } : null,
        position, duration: current.duration, volume: 1,
        crossfade: crossfade && position < crossfade.duration ? crossfade : null }
    },
  }
}

export function createLocalMusicClient(base, { request = fetch } = {}) {
  let cookie = '', session = null
  async function connect() {
    if (cookie) return
    if (!session) session = (async () => {
      const response = await request(new URL('/api/music-admin/session', base), { redirect: 'error', signal: AbortSignal.timeout(7000) })
      const value = response.headers.get('set-cookie')?.match(/(?:^|;\s*)poeruum_music=([a-f0-9]{64})(?:;|$)/)?.[1]
      await response.body?.cancel()
      if (!response.ok || !value) throw Error('Local music manager unavailable')
      cookie = `poeruum_music=${value}`
    })()
    try { await session } finally { session = null }
  }
  return async (path, { method = 'GET', headers = {}, signal } = {}) => {
    if (!['GET', 'HEAD'].includes(method) || !/^\/(radio|tracks\/[a-f0-9-]{36}\/audio)$/.test(path)) throw Error('Invalid local music request')
    for (let attempt = 0; attempt < 2; attempt++) {
      await connect()
      const forwarded = { cookie }
      for (const name of ['range', 'if-range']) if (headers[name]) forwarded[name] = headers[name]
      const response = await request(new URL(`/api/music-admin${path}`, base), { method, headers: forwarded, redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(path === '/radio' ? 7000 : 60000)].filter(Boolean)) })
      if (response.status !== 401 || attempt) return response
      await response.body?.cancel(); cookie = ''
    }
  }
}

export function withLocalPreviewRadio(primary, env, { now = Date.now, request = fetch } = {}) {
  let base
  try {
    base = new URL(env.MALL_RADIO_LOCAL_PREVIEW_URL || '')
    if (base.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(base.hostname)
      || base.username || base.password || base.pathname !== '/' || base.search || base.hash) return primary
  } catch { return primary }
  const client = createLocalMusicClient(base, { request }), clock = createLocalPlaylistClock({ now })
  let refreshed = -Infinity, selected = primary
  const local = createMallRadioService({ now, read: async () => {
    if (now() - refreshed >= 5000) {
      const response = await client('/radio')
      if (!response.ok) { await response.body?.cancel(); throw Error('Local playlist unavailable') }
      clock.update(await response.json()); refreshed = now()
    }
    return clock.read()
  }, stream: (id, req) => client(`/tracks/${id}/audio`, req) })
  async function get() {
    const source = await primary.get()
    selected = source.state === 'unavailable' && env.MALL_RADIO_ENABLED !== 'false' && primary.usage?.enabled !== false ? local : primary
    return selected === local ? local.get() : source
  }
  return { get, async audio(id, req) { await get(); return selected.audio(id, req) },
    async close() { await local.close(); await primary.close() } }
}
