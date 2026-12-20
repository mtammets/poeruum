import { useEffect, useMemo, useRef, useState } from 'react'
import type { StoreDirectoryEntry } from '../shared/store-directory.mjs'
import type { MallActivity, MallBuilding } from '../shared/mall-live-server.mjs'
import { publicMallCatalog } from './lib/directoryPresentation'
import { DirectoryMallRadio } from './lib/directoryMallRadio'
import useSceneFullscreen from './themes/christmas/useChristmasFullscreen'
import DirectoryMallPoster from './DirectoryMallPoster'
import './directoryMall.css'

const unavailable: MallActivity = { version: 1, state: 'unavailable', observedAt: null, hall: 0, stores: [] }

export default function DirectoryMall({ stores, catalogReady = true }: { stores: StoreDirectoryEntry[]; catalogReady?: boolean }) {
  const root = useRef<HTMLElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const media = useRef<HTMLAudioElement>(null)
  const radio = useRef<DirectoryMallRadio | null>(null)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [radioAvailable, setRadioAvailable] = useState(false)
  const fullscreen = useSceneFullscreen(root)
  const [near, setNear] = useState(false)
  const [visible, setVisible] = useState(false)
  const [pageVisible, setPageVisible] = useState(!document.hidden)
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [activity, setActivity] = useState<MallActivity | null>(null)
  const [building, setBuilding] = useState<MallBuilding | null>(null)
  const catalog = useMemo(() => publicMallCatalog(stores), [stores])
  const mounted = near

  useEffect(() => {
    const element = root.current
    if (!element || !fullscreen.expanded) return
    let timer = 0, wakeOnly = false
    let keyboard = !!element.querySelector(':focus-visible') || element.matches(':focus-visible')
    const reveal = () => {
      window.clearTimeout(timer)
      delete element.dataset.controlsHidden
      if (!keyboard) timer = window.setTimeout(() => { element.dataset.controlsHidden = 'true' }, 2000)
    }
    const move = () => { keyboard = false; reveal() }
    const press = () => {
      wakeOnly = element.dataset.controlsHidden === 'true'
      move()
    }
    const click = (event: MouseEvent) => {
      // The first tap on an idle scene reveals its controls without muting it.
      // WebKit can deliver that tap as a click without a preceding pointerdown.
      if (element.dataset.controlsHidden === 'true') { wakeOnly = true; move() }
      if (wakeOnly) { wakeOnly = false; event.preventDefault(); event.stopPropagation() }
    }
    const key = () => { keyboard = true; wakeOnly = false; reveal() }
    const focus = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) key()
    }
    element.addEventListener('pointermove', move, { passive: true })
    element.addEventListener('pointerdown', press, { passive: true })
    element.addEventListener('click', click, true)
    element.addEventListener('focusin', focus)
    document.addEventListener('keydown', key, true)
    reveal()
    return () => {
      window.clearTimeout(timer)
      delete element.dataset.controlsHidden
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerdown', press)
      element.removeEventListener('click', click, true)
      element.removeEventListener('focusin', focus)
      document.removeEventListener('keydown', key, true)
    }
  }, [fullscreen.expanded])

  useEffect(() => {
    if (!media.current) return
    const sound = new DirectoryMallRadio(media.current, (enabled, available) => {
      setSoundEnabled(enabled); setRadioAvailable(available)
    })
    radio.current = sound
    return () => { radio.current = null; sound.dispose() }
  }, [])

  useEffect(() => {
    radio.current?.setVisible(visible && pageVisible && state === 'ready')
  }, [visible, pageVisible, state])

  useEffect(() => {
    const element = root.current
    const preload = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setNear(true) }, { rootMargin: '160px' })
    const viewport = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    if (element) { preload.observe(element); viewport.observe(element) }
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
    if (!mounted || !visible || !pageVisible) return
    let stopped = false, timer = 0
    let controller: AbortController | null = null
    async function refresh() {
      controller = new AbortController()
      const timeout = window.setTimeout(() => controller?.abort(), 7000)
      try {
        await Promise.allSettled(['/api/mall/live', '/api/mall/building'].map(async url => {
          try {
            const response = await fetch(url, { signal: controller!.signal, credentials: 'omit' })
            if (!response.ok) throw Error('Mall source unavailable')
            const value = await response.json()
            if (stopped) return
            if (url === '/api/mall/building') {
              if (value?.version === 1 && Array.isArray(value.rooms)) setBuilding(value as MallBuilding)
            } else setActivity(value?.version === 1 && ['live', 'unavailable'].includes(value.state) ? value : unavailable)
          } catch {
            if (!stopped && url === '/api/mall/live') setActivity(unavailable)
          }
        }))
      } catch {
        if (!stopped) setActivity(unavailable)
      } finally {
        window.clearTimeout(timeout); controller = null
        if (!stopped) timer = window.setTimeout(() => { void refresh() }, import.meta.env.DEV ? 1500 : 10000 + Math.random() * 1000)
      }
    }
    void refresh()
    return () => { stopped = true; controller?.abort(); window.clearTimeout(timer) }
  }, [mounted, visible, pageVisible])

  useEffect(() => {
    if (!mounted) return
    const send = () => {
      const target = frame.current?.contentWindow
      // An unresolved catalogue is not an empty mall. Send the plan and shops
      // together so a plan update cannot start an empty building first.
      if (catalogReady) target?.postMessage({ type: 'mall:catalog', stores: catalog, building }, window.location.origin)
      target?.postMessage({ type: 'mall:playback', active: visible && pageVisible, paused }, window.location.origin)
      target?.postMessage({ type: 'mall:activity', activity: activity ?? unavailable }, window.location.origin)
    }
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'mall:request-catalog') send()
      if (event.data?.type === 'mall:acoustics') radio.current?.setEnvironment(event.data.acoustics)
      if (event.data?.type === 'mall:ready') setState('ready')
      if (event.data?.type === 'mall:error') setState('error')
    }
    window.addEventListener('message', receive); send()
    return () => window.removeEventListener('message', receive)
  }, [activity, building, catalog, catalogReady, mounted, pageVisible, paused, visible, attempt])

  useEffect(() => {
    if (!mounted || !visible || !pageVisible || state !== 'loading') return
    const timeout = window.setTimeout(() => setState('error'), 45000)
    return () => window.clearTimeout(timeout)
  }, [mounted, state, attempt, pageVisible, visible])

  useEffect(() => {
    if (state !== 'error' || !visible || !pageVisible || attempt >= 3) return
    const retry = window.setTimeout(() => { setState('loading'); setAttempt(value => value + 1) }, 10000 * 2 ** attempt)
    return () => window.clearTimeout(retry)
  }, [state, pageVisible, attempt, visible])

  return <section ref={root} className="directory-mall" aria-label="Poeruumi kaubamaja otsevaade"
    aria-busy={state === 'loading'} aria-keyshortcuts="Space F" tabIndex={0}
    data-state={state} data-live-state={activity?.state ?? 'connecting'} data-sound={soundEnabled ? 'on' : 'off'}
    data-fullscreen={fullscreen.expanded ? 'true' : undefined}
    role={fullscreen.fallback ? 'dialog' : undefined} aria-modal={fullscreen.fallback ? true : undefined}
    onKeyDown={event => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code === 'Space' && event.target === event.currentTarget) { event.preventDefault(); setPaused(value => !value) }
      if (event.key.toLowerCase() === 'f') { event.preventDefault(); void fullscreen.toggle() }
    }}>
    <DirectoryMallPoster />
    {mounted && <iframe key={attempt} ref={frame} src="/kaubamaja3d/atrium/index.html" title="Poeruumi kaubamaja otsevaade"
      tabIndex={-1} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />}
    <audio ref={media} preload="none" hidden />
    <button className="directory-mall__sound" type="button" disabled={state !== 'ready' || (!radioAvailable && !soundEnabled)}
      aria-label={soundEnabled ? 'Lülita kaubamaja heli välja' : 'Lülita kaubamaja heli sisse'} aria-pressed={soundEnabled}
      onClick={() => radio.current?.toggle()}>
      <span className="directory-mall__sound-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m11 5-6 4H2v6h3l6 4V5Z" />
          {soundEnabled ? <path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" /> : <path d="m16 9 6 6m0-6-6 6" />}
        </svg>
      </span>
    </button>
    <button ref={fullscreen.button} className="directory-mall__fullscreen" type="button" onClick={() => void fullscreen.toggle()}
      aria-label={fullscreen.expanded ? 'Välju kaubamaja täisekraanivaatest' : 'Ava kaubamaja täisekraanivaade'} aria-pressed={fullscreen.expanded}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {fullscreen.expanded ? <path d="M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5" /> : <path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5" />}
      </svg>
    </button>
  </section>
}
