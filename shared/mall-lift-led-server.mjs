import { DEFAULT_LIFT_LED, parseLiftLedSettings } from '../public/kaubamaja3d/atrium/lift-led-settings.js'

export function createLiftLedService({ read, now = Date.now, ttl = 30000 }) {
  let cached = { ...DEFAULT_LIFT_LED }, pending = null, refreshAt = 0
  return { async get() {
    if (pending) return pending
    if (now() < refreshAt) return cached
    pending = (async () => {
      try { cached = parseLiftLedSettings(await read()) } catch { /* Last known public artwork is safe to retain. */ }
      refreshAt = now() + ttl
      return cached
    })()
    try { return await pending } finally { pending = null }
  } }
}

export function configuredLiftLedService(env) {
  const base = (env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
  return createLiftLedService({ read: async () => {
    if (!base || !key) throw Error('Lift artwork unavailable')
    const r = await fetch(`${base}/rest/v1/rpc/get_mall_lift_led`, {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
      body: '{}', signal: AbortSignal.timeout(4000),
    })
    if (!r.ok) throw Error('Lift artwork unavailable')
    return r.json()
  } })
}

export async function serveLiftLed(req, res, service) {
  const headers = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff',
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=15, s-maxage=30' }
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { ...headers, Allow: 'GET, HEAD', 'Cache-Control': 'no-store' }); res.end(); return
  }
  const body = JSON.stringify(await service.get())
  res.writeHead(200, headers); res.end(req.method === 'HEAD' ? null : body)
}
