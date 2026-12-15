import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createMallRadioCache } from './mall-radio-cache.mjs'
import { configuredMallRadioUsage } from './mall-radio-usage.mjs'

const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
const assetId = value => uuid(value) || typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const seconds = (value, max = 86400) => Number.isFinite(value) && value >= 0 && value <= max
function publicMedia(value) {
  if (!value || !['music', 'announcement', 'jingle'].includes(value.kind) || !assetId(value.id)
    || value.kind === 'music' && !uuid(value.id)) return null
  const intro = value.intro && assetId(value.intro.id) && seconds(value.intro.duration, 15) && value.intro.duration > 0
    ? { id: value.intro.id, duration: value.intro.duration } : null
  return { id: value.id, kind: value.kind, ...(intro ? { intro } : {}) }
}
const silent = () => ({ version: 1, state: 'unavailable', observedAt: null, serverNow: new Date().toISOString(),
  trackId: null, playbackId: null, position: 0, duration: 0, volume: 0 })

export function publicRadioState(value, now = Date.now()) {
  const age = now - Date.parse(value?.observedAt)
  const media = publicMedia(value?.media ?? (uuid(value?.trackId) ? { id: value.trackId, kind: 'music' } : null))
  if (value?.version !== 1 || !['live', 'paused', 'buffering'].includes(value.state)
    || !media || !uuid(value.playbackId) || !Number.isFinite(age) || age < -5000 || age > 15000
    || ![value.position, value.duration].every(n => Number.isFinite(n) && n >= 0 && n <= 86400)
    || !Number.isFinite(value.volume) || value.volume < 0 || value.volume > 1) return silent()
  const mix = value.crossfade, tail = value.overlay, overlayMedia = publicMedia(tail?.media)
  const crossfade = mix && uuid(mix.fromPlaybackId) && seconds(mix.duration, 10) && mix.duration > 0 && seconds(mix.start ?? 0, 10)
    ? { fromPlaybackId: mix.fromPlaybackId, duration: mix.duration, start: mix.start ?? 0 } : null
  const overlay = tail && overlayMedia && uuid(tail.playbackId) && seconds(tail.position, 16) && seconds(tail.duration, 16)
    && tail.duration > 0 && typeof tail.duckMusic === 'boolean'
    ? { media: overlayMedia, playbackId: tail.playbackId, position: tail.position, duration: tail.duration, duckMusic: tail.duckMusic } : null
  return { version: 1, state: value.state, observedAt: new Date(Date.parse(value.observedAt)).toISOString(),
    serverNow: new Date(now).toISOString(), trackId: media.kind === 'music' ? media.id : null, playbackId: value.playbackId,
    position: value.position, duration: value.duration, volume: value.volume, media,
    next: publicMedia(value.next), crossfade, overlay }
}

export function createMallRadioService({ read, stream, now = Date.now, cache, usage, enabled = true }) {
  let cached = silent(), pending = null, expires = 0
  const recent = new Map()
  async function get() {
    if (!enabled || usage?.enabled === false) { recent.clear(); cached = silent(); expires = 0; return cached }
    if (pending) return pending
    if (now() < expires) return cached
    pending = (async () => {
      try { cached = publicRadioState(await read(), now()) } catch { cached = publicRadioState(cached, now()) }
      if (!enabled || usage?.enabled === false) cached = silent()
      for (const media of [cached.media, cached.next, cached.overlay?.media]) if (media) {
        recent.set(media.id, now() + 30000)
        if (media.intro) recent.set(media.intro.id, now() + 30000)
      }
      for (const [id, expiry] of recent) if (expiry < now()) recent.delete(id)
      if (cached.state === 'unavailable') recent.clear()
      expires = now() + 1000
      return cached
    })()
    try { return await pending } finally { pending = null }
  }
  return { get, usage, async close() { await cache?.close(); await usage?.close() }, async audio(trackId, request) {
    await get()
    if (!assetId(trackId) || !recent.has(trackId)) return new Response(null, { status: 403 })
    return cache ? cache.audio(trackId, request) : stream(trackId, request)
  } }
}

export function configuredMallRadioService(env) {
  let base
  try {
    base = new URL(env.MALL_RADIO_SOURCE_URL || '')
    const privateHost = env.MALL_RADIO_PRIVATE_HOST || ''
    const internal = privateHost && /^[a-z0-9-]+:10000$/.test(privateHost) && base.host === privateHost
    if (base.username || base.password || base.search || base.hash || base.protocol !== 'https:'
      && !(base.protocol === 'http:' && (internal || ['localhost', '127.0.0.1'].includes(base.hostname)))) base = null
  } catch { base = null }
  const key = env.MALL_RADIO_SOURCE_KEY || ''
  const request = async (suffix = '', options = {}) => {
    if (!base || key.length < 32) throw Error('Radio source is not configured')
    const url = new URL(base); url.pathname = `${url.pathname.replace(/\/$/, '')}${suffix}`; url.search = ''; url.hash = ''
    return fetch(url, { ...options, redirect: 'error', headers: { ...options.headers, Authorization: `Bearer ${key}` } })
  }
  const usage = configuredMallRadioUsage(env)
  const stream = async (id, req) => {
    if (req.method === 'HEAD') usage.add('source_probes')
    const response = await request(`/audio/${id}`, { method: req.method, headers: req.headers,
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(60000)].filter(Boolean)) })
    if (!response.ok) usage.add('source_errors')
    if (req.method === 'HEAD' || !response.body) return response
    usage.add('source_downloads')
    return new Response(response.body.pipeThrough(new TransformStream({ transform(chunk, controller) {
      usage.add('source_bytes', chunk.length); controller.enqueue(chunk)
    } })), { status: response.status, headers: response.headers })
  }
  const cache = env.MALL_RADIO_CACHE_ENABLED === 'false' ? null : createMallRadioCache({ stream, event: usage.add })
  return createMallRadioService({ usage, cache, enabled: env.MALL_RADIO_ENABLED !== 'false',
    read: async () => {
      const response = await request('', { signal: AbortSignal.timeout(7000) })
      if (!response.ok) throw Error('Radio source unavailable')
      return response.json()
    },
    stream,
  })
}

export async function serveMallRadio(req, res, service) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' }
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { ...headers, Allow: 'GET, HEAD' }); res.end(); return }
  const pathname = (req.url || '').split('?')[0]
  if (pathname === '/api/mall/radio') {
    const body = JSON.stringify(await service.get())
    service.usage?.add('requests'); if (req.method !== 'HEAD') service.usage?.add('state_bytes', Buffer.byteLength(body))
    res.writeHead(200, { ...headers, 'Content-Type': 'application/json' })
    res.end(req.method === 'HEAD' ? null : body); return
  }
  const trackId = /^\/api\/mall\/radio\/audio\/([a-f0-9-]{36}|[a-f0-9]{64})$/i.exec(pathname)?.[1]
  if (!trackId || !assetId(trackId)) { res.writeHead(404, headers); res.end(); return }
  const controller = new AbortController()
  service.usage?.add('requests')
  const disconnect = () => { if (!res.writableFinished) { controller.abort(); service.usage?.add('aborted') } }
  res.once('close', disconnect)
  try {
    const forwarded = {}
    for (const name of ['range', 'if-range']) if (typeof req.headers[name] === 'string') forwarded[name] = req.headers[name]
    const response = await service.audio(trackId, { method: req.method, headers: forwarded, signal: controller.signal })
    if (![200, 206].includes(response.status)) {
      if (response.status === 416 && response.headers.has('content-range')) headers['Content-Range'] = response.headers.get('content-range')
      res.writeHead([403, 404, 416].includes(response.status) ? response.status : 503, headers); res.end()
      await response.body?.cancel(); return
    }
    if (!/^audio\/(mp4|mpeg|ogg)(?:;|$)/.test(response.headers.get('content-type') || '')) throw Error('Invalid audio response')
    for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
      const value = response.headers.get(name); if (value) headers[name] = value
    }
    res.writeHead(response.status, headers)
    if (req.method === 'HEAD' || !response.body) { res.end(); await response.body?.cancel(); return }
    if (service.usage) await pipeline(Readable.fromWeb(response.body), service.usage.counter('listener_bytes'), res)
    else await pipeline(Readable.fromWeb(response.body), res)
  } catch {
    if (!controller.signal.aborted) service.usage?.add('errors')
    if (!res.headersSent) { res.writeHead(503, headers); res.end() }
    else if (!res.writableEnded) res.destroy()
  } finally { res.removeListener('close', disconnect) }
}
