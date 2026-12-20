// An anonymous, short-lived journey. No cookies, localStorage or account IDs.
// A one-use fragment carries it across an intentional shop navigation; fragments
// never reach the HTTP server/referrer and are removed immediately on arrival.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const lifetime = 30 * 60_000
let journey: { id: string; touched: number } | null = null
let consumed = false
let listeners = 0
const historyKey = '__poeruumMallJourney'
let supportUsers = 0
let readingUsers = 0
let lastViewStarted = 0
const presenceReports = new Set<() => void>()
let supportFallback: { stop: () => void } | null = null

function ensureActivityPresence() {
  if ((supportUsers || readingUsers) && !presenceReports.size && !supportFallback) supportFallback = startMallPresence(undefined, true)
}

function activityChanged() {
  if (!supportUsers && !readingUsers) {
    const fallback = supportFallback
    supportFallback = null
    fallback?.stop()
  } else ensureActivityPresence()
  presenceReports.forEach(send => send())
}

// Only the fact of reading is sent; never the article, text or zodiac sign.
export function startMallReadingPresence() {
  readingUsers++
  activityChanged()
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    readingUsers--
    activityChanged()
  }
}

// Reuse the anonymous journey and current page; no conversation data is sent.
export function startMallSupportPresence() {
  supportUsers++
  activityChanged()
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    supportUsers--
    activityChanged()
  }
}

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
    const saved = window.history.state?.[historyKey]
    if (id) journey = { id, touched: now }
    else if (saved && uuid.test(saved.id) && now >= saved.touched && now - saved.touched < lifetime) journey = saved
    const params = new URLSearchParams(window.location.hash.slice(1))
    if (params.has('prvisit')) {
      const clean = new URL(window.location.href)
      clean.hash = ['store-directory-heading', 'poeruumi-lood', 'horoskoop'].includes(params.get('pranchor') ?? '') ? params.get('pranchor')! : ''
      window.history.replaceState(window.history.state, '', clean)
    }
  }
  if (!journey || now < journey.touched || now - journey.touched >= lifetime) journey = { id: crypto.randomUUID(), touched: now }
  journey.touched = now
  if (typeof window !== 'undefined') window.history.replaceState({ ...window.history.state, [historyKey]: journey }, '')
  return journey.id
}

function decorate(event: Event) {
  if (!(event.target instanceof Element)) return
  const anchor = event.target.closest<HTMLAnchorElement>('a[href]')
  if (!anchor || anchor.hasAttribute('download')) return
  const url = new URL(anchor.href, window.location.href)
  const storeLink = url.searchParams.get('from') === 'kaubamaja'
  const directoryLink = url.hostname === 'kaubamaja.poeruum.ee' && (/^\/(?:lood|horoskoop)(?:\/|$)/.test(url.pathname) || url.pathname === '/')
  if (url.protocol !== 'https:' || (!storeLink && !directoryLink)) return
  if (url.origin === window.location.origin && (!directoryLink || url.pathname === window.location.pathname)) return
  // The actual return link has this anchor. Preserve it across the handoff;
  // unrelated fragments (including OAuth) must remain untouched.
  const fragment = new URLSearchParams(url.hash.slice(1))
  const anchorName = url.hash.startsWith('#prvisit=') ? fragment.get('pranchor') : url.hash.slice(1)
  const returnAnchor = directoryLink && ['store-directory-heading', 'poeruumi-lood', 'horoskoop'].includes(anchorName ?? '')
  if (url.hash && !url.hash.startsWith('#prvisit=') && !returnAnchor) return
  url.hash = new URLSearchParams({ prvisit: getMallJourneyId(), prtime: String(Date.now()), ...(returnAnchor ? {pranchor:anchorName!} : {}) }).toString()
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

export function startMallPresence(storeId?: string, fallback = false) {
  const base = String(import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '')
  // Production visitors only. Existing callers already exclude preview/admins.
  if (!base.startsWith('https:') || /localhost$/.test(location.hostname)) return { activity: (product?: string) => { void product }, stop: () => {} }
  if (!fallback && supportFallback) {
    const previousFallback = supportFallback
    supportFallback = null
    previousFallback.stop()
  }
  const stopLinks = startMallJourneyLinks()
  const viewId = crypto.randomUUID()
  const nextViewStarted = () => lastViewStarted = Math.max(Date.now(), lastViewStarted + 1)
  let viewStarted = nextViewStarted()
  let stopped = false, inFlight = false, again = false, product: string | undefined, previous = 0
  const payload = (leaving = false) => JSON.stringify({ session_id: getMallJourneyId(), store_id: storeId ?? null, product_id: product ?? null,
    view_id: viewId, view_started: viewStarted, leaving, ...(supportUsers > 0 ? { support_active: true } : {}),
    reading_active: !leaving && !storeId && !supportUsers && readingUsers > 0 && document.visibilityState === 'visible' })
  const send = async (force = false) => {
    if (stopped || !force && document.visibilityState !== 'visible') return
    if (inFlight) { again = true; return }
    if (Date.now() - previous < 1000) return
    previous = Date.now(); inFlight = true
    try {
      await fetch(`${base}/functions/v1/mall-presence`, { method: 'POST', credentials: 'omit', keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: payload(),
      })
    } catch { /* Optional display telemetry must never affect navigation. */ }
    finally { inFlight = false; if (again && !stopped) { again = false; previous = 0; void send(true) } }
  }
  const visible = () => { previous = 0; void send(readingUsers > 0) }
  const leave = () => {
    if (!stopped) void fetch(`${base}/functions/v1/mall-presence`, { method:'POST', credentials:'omit', keepalive:true,
      headers:{'Content-Type':'text/plain;charset=UTF-8'}, body:payload(true) }).catch(() => {})
  }
  const restored = (event: PageTransitionEvent) => {
    if (event.persisted) { viewStarted = nextViewStarted(); previous = 0; void send() }
  }
  const supportChanged = () => { previous = 0; void send(true) }
  presenceReports.add(supportChanged)
  const timer = window.setInterval(() => { void send() }, 20_000)
  document.addEventListener('visibilitychange', visible)
  window.addEventListener('pagehide', leave)
  window.addEventListener('pageshow', restored)
  void send()
  return {
    activity(nextProduct?: string) { if (nextProduct !== product) { product = nextProduct; previous = 0; void send() } },
    stop() {
      if (stopped) return
      leave(); stopped = true; clearInterval(timer); stopLinks(); presenceReports.delete(supportChanged)
      document.removeEventListener('visibilitychange', visible); window.removeEventListener('pagehide', leave); window.removeEventListener('pageshow', restored)
      queueMicrotask(ensureActivityPresence)
    },
  }
}
