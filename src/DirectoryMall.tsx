import { useEffect, useMemo, useRef, useState } from 'react'
import type { StoreDirectoryEntry } from '../shared/store-directory.mjs'
import { publicMallCatalog } from './lib/directoryPresentation'
import useChristmasFullscreen from './themes/christmas/useChristmasFullscreen'
import './directoryMall.css'

export default function DirectoryMall({ stores }: { stores: StoreDirectoryEntry[] }) {
  const root = useRef<HTMLElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [near, setNear] = useState(false)
  const [visible, setVisible] = useState(false)
  const [pageVisible, setPageVisible] = useState(!document.hidden)
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const catalog = useMemo(() => publicMallCatalog(stores), [stores])
  const fullscreen = useChristmasFullscreen(root)
  const mounted = near && catalog.length > 0 && state !== 'error'

  useEffect(() => {
    if (!root.current) return
    const preload = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setNear(true) }, { rootMargin: '160px' })
    const viewport = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    preload.observe(root.current); viewport.observe(root.current)
    const visibility = () => setPageVisible(!document.hidden)
    document.addEventListener('visibilitychange', visibility)
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const motion = () => setPaused(preference.matches)
    preference.addEventListener('change', motion)
    return () => {
      preload.disconnect(); viewport.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      preference.removeEventListener('change', motion)
    }
  }, [])

  useEffect(() => {
    if (!mounted) return
    const send = () => {
      frame.current?.contentWindow?.postMessage({ type: 'mall:catalog', stores: catalog }, window.location.origin)
      frame.current?.contentWindow?.postMessage({ type: 'mall:playback', active: visible && pageVisible, paused }, window.location.origin)
    }
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'mall:request-catalog') send()
      if (event.data?.type === 'mall:ready') setState('ready')
      if (event.data?.type === 'mall:error') setState('error')
    }
    window.addEventListener('message', receive)
    send()
    return () => window.removeEventListener('message', receive)
  }, [catalog, mounted, pageVisible, paused, visible, attempt])

  useEffect(() => {
    if (!mounted || state !== 'loading') return
    const timeout = window.setTimeout(() => setState('error'), 45000)
    return () => window.clearTimeout(timeout)
  }, [mounted, state, attempt])

  return <section ref={root} className="directory-mall" aria-label="Poeruumi 3D-kaubamaja"
    data-state={state} data-fullscreen={fullscreen.expanded ? 'true' : undefined}
    role={fullscreen.fallback ? 'dialog' : undefined} aria-modal={fullscreen.fallback ? true : undefined}>
    <h1 className="directory-mall__heading">Avasta Poeruumi kaubamaja</h1>
    <div className="directory-mall__stage">
      {mounted && <iframe key={attempt} ref={frame} src="/kaubamaja3d/atrium/index.html" title="Jalutuskäik Poeruumi kaubamajas"
        tabIndex={-1} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />}
      {state !== 'ready' && <div className="directory-mall__placeholder" role="status">
        <span className="directory-mall__eyebrow">Poeruumi Kaubamaja</span>
        <h2>Astume sisse.</h2>
        <p>{state === 'error' ? '3D-vaadet ei saanud avada. Kõik poed ja tooted leiad ka allpool.'
          : catalog.length ? 'Kaubamaja avab uksed…' : 'Laadin kaubamaja poode…'}</p>
        {state === 'error' && <button type="button" onClick={() => { setState('loading'); setAttempt(value => value + 1) }}>Proovi uuesti</button>}
      </div>}
    </div>
    <div className="directory-mall__bar">
      <a href="#store-directory-heading">Avasta poode <span aria-hidden="true">↓</span></a>
      <div className="directory-mall__controls">
        <button type="button" disabled={state !== 'ready'} aria-pressed={paused} onClick={() => setPaused(value => !value)}>
          {paused ? 'Jätka liikumist' : 'Peata liikumine'}
        </button>
        <button ref={fullscreen.button} type="button" aria-pressed={fullscreen.expanded} onClick={() => void fullscreen.toggle()}>
          {fullscreen.expanded ? 'Välju täisekraanilt' : 'Täisekraan'}
        </button>
      </div>
    </div>
  </section>
}
