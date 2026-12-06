// An anonymous, short-lived journey. No cookies, localStorage or account IDs.
// A one-use fragment carries it across an intentional shop navigation; fragments
// never reach the HTTP server/referrer and are removed immediately on arrival.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const lifetime = 30 * 60_000
let journey: { id: string; touched: number } | null = null
let consumed = false
let listeners = 0

export function readJourneyFragment(hash: string, now: number): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const id = params.get('prvisit'), at = Number(params.get('prtime'))
  return id && uuid.test(id) && Number.isFinite(at) && now >= at && now - at < 120_000 ? id : null
}

export function getMallJourneyId() {
  const now = Date.now()
  if (!consumed && typeof window !== 'undefined') {
    consumed = true
    const id = readJourneyFragment(window.location.hash, now)
    if (id) journey = { id, touched: now }
    const params = new URLSearchParams(window.location.hash.slice(1))
    if (params.has('prvisit')) {
      params.delete('prvisit'); params.delete('prtime')
      const clean = new URL(window.location.href)
      clean.hash = params.toString()
      window.history.replaceState(window.history.state, '', clean)
    }
  }
  if (!journey || now < journey.touched || now - journey.touched >= lifetime) journey = { id: crypto.randomUUID(), touched: now }
  journey.touched = now
  return journey.id
}

function decorate(event: Event) {
  if (!(event.target instanceof Element)) return
  const anchor = event.target.closest<HTMLAnchorElement>('a[href]')
  if (!anchor || anchor.hasAttribute('download')) return
  const url = new URL(anchor.href, window.location.href)
  const storeLink = url.searchParams.get('from') === 'kaubamaja'
  const directoryLink = url.hostname === 'kaubamaja.poeruum.ee' && url.pathname === '/'
  if (url.protocol !== 'https:' || (!storeLink && !directoryLink) || url.origin === window.location.origin) return
  // Don't overwrite fragment navigation or OAuth data.
  if (url.hash && !url.hash.startsWith('#prvisit=')) return
  url.hash = new URLSearchParams({ prvisit: getMallJourneyId(), prtime: String(Date.now()) }).toString()
  anchor.href = url.toString()
}

export function startMallJourneyLinks() {
  getMallJourneyId()
  if (++listeners === 1) {
    document.addEventListener('click', decorate, true)
    document.addEventListener('auxclick', decorate, true)
  }
  return () => {
    if (--listeners === 0) {
      document.removeEventListener('click', decorate, true)
      document.removeEventListener('auxclick', decorate, true)
    }
  }
}

export function startMallPresence(storeId?: string) {
  const base = String(import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '')
  // Production visitors only. Existing callers already exclude preview/admins.
  if (!base.startsWith('https:') || /localhost$/.test(location.hostname)) return { activity: (product?: string) => { void product }, stop: () => {} }
  const stopLinks = startMallJourneyLinks()
  let stopped = false, inFlight = false, again = false, product: string | undefined, previous = 0
  const send = async () => {
    if (stopped || document.visibilityState !== 'visible') return
    if (inFlight) { again = true; return }
    if (Date.now() - previous < 1000) return
    previous = Date.now(); inFlight = true
    try {
      await fetch(`${base}/functions/v1/mall-presence`, { method: 'POST', credentials: 'omit', keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ session_id: getMallJourneyId(), store_id: storeId ?? null, product_id: product ?? null }),
      })
    } catch { /* Optional display telemetry must never affect navigation. */ }
    finally { inFlight = false; if (again && !stopped) { again = false; previous = 0; void send() } }
  }
  const visible = () => { void send() }
  const timer = window.setInterval(visible, 20_000)
  document.addEventListener('visibilitychange', visible)
  void send()
  return {
    activity(nextProduct?: string) { if (nextProduct !== product) { product = nextProduct; previous = 0; void send() } },
    stop() { stopped = true; clearInterval(timer); stopLinks(); document.removeEventListener('visibilitychange', visible) },
  }
}
