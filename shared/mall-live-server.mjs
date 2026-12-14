import { createHash } from 'node:crypto'

const MAX_SOURCE_AGE = 35000
const MAX_PEOPLE = 10000
const publicId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value)
const empty = () => ({ version: 1, state: 'unavailable', observedAt: null, hall: 0, stores: [] })

// Only counts for published shops leave this server. In particular, never
// forward visitor IDs, product views, support activity or device credentials.
export function aggregateMallActivity(scene, now = Date.now()) {
  const observed = Date.parse(scene?.server_time)
  if (!scene || !Array.isArray(scene.stores) || !Array.isArray(scene.visitors)
    || !Number.isFinite(observed) || observed > now + 5000 || now - observed > MAX_SOURCE_AGE
    || (scene.state !== undefined && scene.state !== 'live')) return empty()
  const stores = new Map(scene.stores.slice(0, 200)
    .filter(store => store?.status === 'open' && publicId(store.id)).map(store => [store.id, 0]))
  const seen = new Set()
  let hall = 0, people = 0
  for (const visitor of scene.visitors.slice(0, 20000)) {
    const lastSeen = Date.parse(visitor?.seen_at)
    if (!visitor || typeof visitor.id !== 'string' || seen.has(visitor.id) || visitor.active === false
      || visitor.support_active === true || !Number.isFinite(lastSeen)
      || lastSeen > observed + 5000 || observed - lastSeen > 75000) continue
    seen.add(visitor.id)
    if (visitor.store_id == null || visitor.store_id === '') hall++
    else if (stores.has(visitor.store_id)) stores.set(visitor.store_id, stores.get(visitor.store_id) + 1)
    else continue
    if (++people >= MAX_PEOPLE) break
  }
  return {
    version: 1, state: 'live', observedAt: new Date(observed).toISOString(), hall,
    stores: [...stores].filter(([, count]) => count > 0).sort(([a], [b]) => a.localeCompare(b)).map(([id, count]) => ({ id, count })),
  }
}

export function createMallLiveService({ readScene, now = Date.now, ttl = 10000 }) {
  let cached = empty(), pending = null, refreshAt = 0, failures = 0, reads = 0
  async function get() {
    if (pending) return pending
    if (now() < refreshAt) return cached
    pending = (async () => {
      try {
        reads++
        cached = aggregateMallActivity(await readScene(), now())
        failures = cached.state === 'live' ? 0 : failures + 1
      } catch {
        // Never expose backend exceptions or keep presenting an old visit as live.
        cached = empty(); failures++
      }
      refreshAt = now() + Math.min(60000, ttl * 2 ** Math.min(failures, 3))
      return cached
    })()
    try { return await pending } finally { pending = null }
  }
  return { get, get diagnostics() { return { reads, refreshAt, failures } } }
}

export function configuredMallLiveService(env) {
  const base = (env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
  const token = env.MALL_LIVE_DISPLAY_TOKEN || ''
  return createMallLiveService({ readScene: async () => {
    if (!base || !key || !token) throw Error('Live source is not configured')
    const response = await fetch(`${base}/rest/v1/rpc/mall_display_scene`, {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ display_token: token }), signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) throw Error('Live source unavailable')
    return response.json()
  } })
}

export async function serveMallLive(req, res, service) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' }); res.end(); return
  }
  const value = await service.get(), body = JSON.stringify(value)
  const etag = `"${createHash('sha256').update(body).digest('hex').slice(0, 24)}"`
  const headers = {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=5, s-maxage=10',
    'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', ETag: etag,
  }
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return }
  res.writeHead(200, headers); res.end(req.method === 'HEAD' ? null : body)
}
