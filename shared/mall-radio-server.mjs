import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
const silent = () => ({ version: 1, state: 'unavailable', observedAt: null, serverNow: new Date().toISOString(),
  trackId: null, playbackId: null, position: 0, duration: 0, volume: 0 })

export function publicRadioState(value, now = Date.now()) {
  const age = now - Date.parse(value?.observedAt)
  if (value?.version !== 1 || !['live', 'paused'].includes(value.state)
    || !uuid(value.trackId) || !uuid(value.playbackId) || !Number.isFinite(age) || age < -5000 || age > 15000
    || ![value.position, value.duration].every(n => Number.isFinite(n) && n >= 0 && n <= 86400)
    || !Number.isFinite(value.volume) || value.volume < 0 || value.volume > 1) return silent()
  return { version: 1, state: value.state, observedAt: new Date(Date.parse(value.observedAt)).toISOString(),
    serverNow: new Date(now).toISOString(), trackId: value.trackId, playbackId: value.playbackId,
    position: value.position, duration: value.duration, volume: value.volume }
}

export function createMallRadioService({ read, stream, now = Date.now }) {
  let cached = silent(), pending = null, expires = 0
  const recent = new Map()
  async function get() {
    if (pending) return pending
    if (now() < expires) return cached
    pending = (async () => {
      try { cached = publicRadioState(await read(), now()) } catch { cached = silent() }
      if (cached.trackId) recent.set(cached.trackId, now() + 30000)
      for (const [id, expiry] of recent) if (expiry < now()) recent.delete(id)
      if (cached.state === 'unavailable') recent.clear()
      expires = now() + 1000
      return cached
    })()
    try { return await pending } finally { pending = null }
  }
  return { get, async audio(trackId, request) {
    await get()
    if (!uuid(trackId) || !recent.has(trackId)) return new Response(null, { status: 403 })
    return stream(trackId, request)
  } }
}

export function configuredMallRadioService(env) {
  let base
  try {
    base = new URL(env.MALL_RADIO_SOURCE_URL || '')
    if (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(base.hostname))) base = null
  } catch { base = null }
  const key = env.MALL_RADIO_SOURCE_KEY || ''
  const request = async (suffix = '', options = {}) => {
    if (!base || key.length < 32) throw Error('Radio source is not configured')
    const url = new URL(base); url.pathname = `${url.pathname.replace(/\/$/, '')}${suffix}`; url.search = ''; url.hash = ''
    return fetch(url, { ...options, redirect: 'error', headers: { ...options.headers, Authorization: `Bearer ${key}` } })
  }
  return createMallRadioService({
    read: async () => {
      const response = await request('', { signal: AbortSignal.timeout(7000) })
      if (!response.ok) throw Error('Radio source unavailable')
      return response.json()
    },
    stream: (id, req) => request(`/audio/${id}`, { method: req.method, headers: req.headers,
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(60000)]) }),
  })
}

export async function serveMallRadio(req, res, service) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' }
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { ...headers, Allow: 'GET, HEAD' }); res.end(); return }
  const pathname = (req.url || '').split('?')[0]
  if (pathname === '/api/mall/radio') {
    res.writeHead(200, { ...headers, 'Content-Type': 'application/json' })
    res.end(req.method === 'HEAD' ? null : JSON.stringify(await service.get())); return
  }
  const trackId = /^\/api\/mall\/radio\/audio\/([a-f0-9-]{36})$/i.exec(pathname)?.[1]
  if (!trackId || !uuid(trackId)) { res.writeHead(404, headers); res.end(); return }
  const controller = new AbortController()
  const disconnect = () => { if (!res.writableFinished) controller.abort() }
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
    await pipeline(Readable.fromWeb(response.body), res)
  } catch {
    if (!res.headersSent) { res.writeHead(503, headers); res.end() }
    else if (!res.writableEnded) res.destroy()
  } finally { res.removeListener('close', disconnect) }
}
