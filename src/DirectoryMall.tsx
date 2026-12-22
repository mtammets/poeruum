import { useEffect, useMemo, useRef, useState } from 'react'
import type { StoreDirectoryEntry } from '../shared/store-directory.mjs'
import type { MallActivity, MallBuilding } from '../shared/mall-live-server.mjs'
import { publicMallCatalog } from './lib/directoryPresentation'
import { DirectoryMallMusic, type MallMusicStatus } from './lib/directoryMallMusic'
import { mallRecovery } from './lib/directoryMallRecovery'
import useSceneFullscreen from './themes/christmas/useChristmasFullscreen'
import DirectoryMallPoster from './DirectoryMallPoster'
import DirectoryMallLoading from './DirectoryMallLoading'
import './directoryMall.css'
import type { MallOpening } from '../public/kaubamaja3d/atrium/opening.js'

const unavailable: MallActivity = { version: 1, state: 'unavailable', observedAt: null, hall: 0, stores: [] }
const prefersManualStart = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
  || mallRecovery.needsManualStart()

function PlayIcon() {
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.7c0-.8.9-1.3 1.6-.9l10 6.3a1 1 0 0 1 0 1.8l-10 6.3c-.7.4-1.6-.1-1.6-.9V5.7Z" /></svg>
}

export default function DirectoryMall({ stores, catalogReady = true }: { stores: StoreDirectoryEntry[]; catalogReady?: boolean }) {
  const root = useRef<HTMLElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const media = useRef<HTMLAudioElement>(null)
  const music = useRef<DirectoryMallMusic | null>(null)
  const opening = useRef<MallOpening | null>(null)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [musicStatus, setMusicStatus] = useState<MallMusicStatus>('off')
  const fullscreen = useSceneFullscreen(root)
  const [near, setNear] = useState(false)
  const [visible, setVisible] = useState(false)
  const [pageVisible, setPageVisible] = useState(!document.hidden)
  const [paused, setPaused] = useState(() => document.querySelector<HTMLElement>('#poeruum-directory-opening .directory-mall__opening-toggle')?.dataset.userPaused === 'true')
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>(() => prefersManualStart()
    && document.querySelector<HTMLElement>('#poeruum-directory-opening .directory-mall__opening-toggle')?.dataset.userStarted !== 'true' ? 'idle' : 'loading')
  const [revealed, setRevealed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [safeStart, setSafeStart] = useState(() => mallRecovery.needsManualStart())
  const recoveryTimeout = useRef<number | null>(null)
  const [activity, setActivity] = useState<MallActivity | null>(null)
  const [building, setBuilding] = useState<MallBuilding | null>(null)
  const catalog = useMemo(() => publicMallCatalog(stores), [stores])
  const sentCatalog = useRef<{ target: Window; catalog: typeof catalog; building: MallBuilding | null; posterAspect: number | null } | null>(null)
  const mounted = near && state !== 'idle' && state !== 'error'

  const togglePlayback = () => {
    if (state === 'idle') { opening.current?.setPlaying(true, true); setPaused(false); setState('loading') }
    else if (state === 'ready' || state === 'loading') { opening.current?.setPlaying(paused, true); setPaused(value => !value) }
  }
  const retry = () => {
    setRevealed(false); setSafeStart(true); setState('loading'); setAttempt(value => value + 1)
    root.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (!mounted || !pageVisible) { mallRecovery.clear(); return }
    mallRecovery.mark()
    const timer = window.setInterval(() => mallRecovery.mark(), 15_000)
    const leave = () => mallRecovery.clear()
    const resume = () => mallRecovery.mark()
    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', resume)
    return () => {
      window.clearInterval(timer); mallRecovery.clear()
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('pageshow', resume)
    }
  }, [mounted, pageVisible])

  useEffect(() => () => {
    if (recoveryTimeout.current !== null) window.clearTimeout(recoveryTimeout.current)
  }, [])

  useEffect(() => {
    if (state !== 'ready') { setRevealed(false); return }
    // The opening's transition normally releases the video decoder. Also cover reduced
    // motion, background tabs and browsers that omit transitionend.
    const timer = window.setTimeout(() => setRevealed(true), window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450)
    return () => window.clearTimeout(timer)
  }, [state, attempt])

  useEffect(() => {
    const element = root.current
    if (!element || !visible || !pageVisible || paused || musicStatus === 'error'
      || (state !== 'loading' && state !== 'ready')) return
    let timer = 0, wakeOnly = false
    const keyboardFocused = () => !!element.querySelector(':focus-visible') || element.matches(':focus-visible')
    let keyboard = keyboardFocused()
    const reveal = () => {
      window.clearTimeout(timer)
      delete element.dataset.controlsHidden
      if (!keyboard) timer = window.setTimeout(() => {
        if (!keyboardFocused()) element.dataset.controlsHidden = 'true'
      }, 2000)
    }
    const wake = () => { keyboard = false; reveal() }
    const move = (event: PointerEvent) => { if (event.pointerType === 'mouse') wake() }
    const press = () => {
      wakeOnly = element.dataset.controlsHidden === 'true'
      wake()
    }
    const click = (event: MouseEvent) => {
      // The first tap on an idle scene only reveals its controls.
      // WebKit can deliver that tap as a click without a preceding pointerdown.
      if (element.dataset.controlsHidden === 'true') { wakeOnly = true; wake() }
      if (wakeOnly) { wakeOnly = false; event.preventDefault(); event.stopPropagation() }
    }
    const key = () => { keyboard = true; wakeOnly = false; reveal() }
    const focus = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) key()
    }
    const blur = (event: FocusEvent) => {
      if (!(event.relatedTarget instanceof Node) || !element.contains(event.relatedTarget)) wake()
    }
    element.addEventListener('pointermove', move, { passive: true })
    element.addEventListener('pointerdown', press, { passive: true })
    element.addEventListener('click', click, true)
    element.addEventListener('focusin', focus)
    element.addEventListener('focusout', blur)
    element.addEventListener('keydown', key, true)
    reveal()
    return () => {
      window.clearTimeout(timer)
      delete element.dataset.controlsHidden
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerdown', press)
      element.removeEventListener('click', click, true)
      element.removeEventListener('focusin', focus)
      element.removeEventListener('focusout', blur)
      element.removeEventListener('keydown', key, true)
    }
  }, [fullscreen.expanded, musicStatus, pageVisible, paused, state, visible])

  useEffect(() => {
    if (!media.current) return
    const sound = new DirectoryMallMusic(media.current, (enabled, status) => {
      setSoundEnabled(enabled); setMusicStatus(status)
    })
    music.current = sound
    return () => { music.current = null; sound.dispose() }
  }, [])

  useEffect(() => {
    music.current?.setVisible(visible && pageVisible && (state === 'ready' || state === 'loading') && !paused)
  }, [visible, pageVisible, state, revealed, paused])

  useEffect(() => {
    const element = root.current
    const preload = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setNear(true) }, { rootMargin: '160px' })
    const viewport = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    if (element) { preload.observe(element); viewport.observe(element) }
    const visibility = () => setPageVisible(!document.hidden)
    document.addEventListener('visibilitychange', visibility)
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    // A preference change may pause playback, but must not undo a user's pause.
    const motion = () => { if (preference.matches) setPaused(true) }
    preference.addEventListener('change', motion)
    return () => {
      preload.disconnect(); viewport.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      preference.removeEventListener('change', motion)
    }
  }, [])

  useEffect(() => {
    if (!mounted || !visible || !pageVisible || paused) return
    let stopped = false, timer = 0
    let buildingRefreshAt = 0
    let controller: AbortController | null = null
    async function refresh() {
      controller = new AbortController()
      const timeout = window.setTimeout(() => controller?.abort(), 7000)
      try {
        const urls = ['/api/mall/live']
        if (Date.now() >= buildingRefreshAt) {
          urls.push('/api/mall/building')
          buildingRefreshAt = Date.now() + 15_000
        }
        await Promise.allSettled(urls.map(async url => {
          try {
            const response = await fetch(url, { signal: controller!.signal, credentials: 'omit' })
            if (!response.ok) throw Error('Mall source unavailable')
            const value = await response.json()
            if (stopped) return
            if (url === '/api/mall/building') {
              if (value?.version === 1 && Array.isArray(value.rooms)) {
                setBuilding(value as MallBuilding)
                buildingRefreshAt = Date.now() + 60_000
              }
            } else setActivity(value?.version === 1 && ['live', 'unavailable'].includes(value.state) ? value : unavailable)
          } catch {
            if (!stopped && url === '/api/mall/live') setActivity(unavailable)
          }
        }))
      } catch {
        if (!stopped) setActivity(unavailable)
      } finally {
        window.clearTimeout(timeout); controller = null
        if (!stopped) timer = window.setTimeout(() => { void refresh() }, 1500)
      }
    }
    void refresh()
    return () => { stopped = true; controller?.abort(); window.clearTimeout(timer) }
  }, [mounted, visible, pageVisible, paused, state])

  useEffect(() => {
    if (!mounted) { sentCatalog.current = null; return }
    const send = (requested = false) => {
      const target = frame.current?.contentWindow
      // An unresolved catalogue is not an empty mall. Send the plan and shops
      // together so a plan update cannot start an empty building first.
      const poster = root.current?.querySelector('picture img') as HTMLImageElement | null
      const posterAspect = opening.current?.snapshot().posterAspect ?? (poster?.naturalHeight ? poster.naturalWidth / poster.naturalHeight : null)
      const previous = sentCatalog.current
      if (catalogReady && target && (requested || previous?.target !== target || previous.catalog !== catalog
        || previous.building !== building || previous.posterAspect !== posterAspect)) {
        target.postMessage({ type: 'mall:catalog', stores: catalog, building, posterAspect }, window.location.origin)
        sentCatalog.current = { target, catalog, building, posterAspect }
      }
      target?.postMessage({ type: 'mall:playback', active: visible && pageVisible, paused: paused || state !== 'ready' }, window.location.origin)
      target?.postMessage({ type: 'mall:activity', activity: activity ?? unavailable }, window.location.origin)
    }
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'mall:request-catalog') send(true)
      if (event.data?.type === 'mall:acoustics') music.current?.setEnvironment(event.data.acoustics)
      if (event.data?.type === 'mall:context-lost') {
        setState('loading')
        if (recoveryTimeout.current !== null) window.clearTimeout(recoveryTimeout.current)
        recoveryTimeout.current = window.setTimeout(() => { recoveryTimeout.current = null; setState('error') }, 15_000)
      }
      if (event.data?.type === 'mall:ready') {
        // Match the opening's compositor animation before revealing WebGL.
        frame.current?.contentWindow?.postMessage({ type: 'mall:reveal', ...opening.current?.snapshot(), paused }, window.location.origin)
      }
      if (event.data?.type === 'mall:reveal-ready' || event.data?.type === 'mall:error') {
        if (recoveryTimeout.current !== null) window.clearTimeout(recoveryTimeout.current)
        recoveryTimeout.current = null
        setState(event.data.type === 'mall:reveal-ready' ? 'ready' : 'error')
      }
    }
    window.addEventListener('message', receive); send()
    return () => window.removeEventListener('message', receive)
  }, [activity, building, catalog, catalogReady, mounted, pageVisible, paused, revealed, state, visible, attempt])

  useEffect(() => {
    if (!mounted || !visible || !pageVisible || state !== 'loading') return
    const timeout = window.setTimeout(() => setState('error'), 45000)
    return () => window.clearTimeout(timeout)
  }, [mounted, state, attempt, pageVisible, visible])

  return <section ref={root} className="directory-mall" aria-label="Poeruumi 3D-kaubamaja"
    aria-busy={state === 'loading'} aria-keyshortcuts="Space F" tabIndex={0}
    data-state={state} data-live-state={activity?.state ?? 'connecting'} data-sound={soundEnabled ? 'on' : 'off'}
    data-paused={paused ? 'true' : undefined} data-revealed={revealed ? 'true' : undefined}
    data-fullscreen={fullscreen.expanded ? 'true' : undefined}
    role={fullscreen.fallback ? 'dialog' : undefined} aria-modal={fullscreen.fallback ? true : undefined}
    onKeyDown={event => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code === 'Space' && event.target === event.currentTarget) { event.preventDefault(); togglePlayback() }
      if (event.key.toLowerCase() === 'f') { event.preventDefault(); void fullscreen.toggle() }
    }}
    onClick={event => { if (event.target === event.currentTarget) togglePlayback() }}
    onTransitionEnd={event => {
      if (state === 'ready' && event.propertyName === 'opacity' && event.target instanceof HTMLElement && event.target.classList.contains('directory-mall__poster')) setRevealed(true)
    }}>
    <DirectoryMallPoster opening={opening} playing={visible && pageVisible && !paused && (state === 'loading' || state === 'ready')} released={state === 'ready' && revealed} />
    {mounted && <iframe key={attempt} ref={frame} src={`/kaubamaja3d/atrium/index.html${safeStart ? '?recovery=1' : ''}`} title="Poeruumi 3D-kaubamaja" aria-hidden={state !== 'ready'}
      tabIndex={-1} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />}
    <audio ref={media} preload="none" hidden />
    <DirectoryMallLoading active={state === 'loading'} />
    {(state === 'idle' || state === 'ready' && paused) && <button className="directory-mall__play" type="button"
      aria-label={state === 'idle' ? 'Käivita kaubamaja vaade' : 'Jätka kaubamaja vaadet'}
      onClick={() => { togglePlayback(); root.current?.focus({ preventScroll: true }) }}><PlayIcon /></button>}
    {state === 'error' && <div className="directory-mall__error">
      <p role="status">Vaade ei avanenud</p>
      <button type="button" onClick={retry}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M6.1 6.1A8 8 0 0 1 20 12M4 12a8 8 0 0 0 13.9 5.9" /></svg>
        Proovi uuesti
      </button>
    </div>}
    {(state === 'ready' || state === 'loading' || fullscreen.expanded) && <div className="directory-mall__controls" role="group" aria-label="Kaubamaja vaate juhtimine">
      <button className="directory-mall__pause" type="button" disabled={state === 'error'}
        aria-label={paused ? 'Jätka kaubamaja vaadet' : 'Peata kaubamaja vaade'} onClick={togglePlayback}>
        {paused ? <PlayIcon /> : <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>}
      </button>
      <button className="directory-mall__sound" type="button" disabled={state === 'idle' || state === 'error' || paused}
        data-status={musicStatus} aria-label={musicStatus === 'error' ? 'Proovi kaubamaja muusikat uuesti' : soundEnabled ? 'Lülita kaubamaja heli välja' : 'Lülita kaubamaja heli sisse'} aria-pressed={soundEnabled}
        onClick={() => music.current?.toggle()}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m11 5-6 4H2v6h3l6 4V5Z" />
          {musicStatus === 'playing' ? <path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" /> : <path d="m16 9 6 6m0-6-6 6" />}
        </svg>
      </button>
      <span className="directory-mall__control-divider" aria-hidden="true" />
      {(musicStatus === 'loading' || musicStatus === 'error') && <span className="directory-mall__sound-status" role="status">{musicStatus === 'loading' ? 'Muusika laadimine…' : 'Muusika ei käivitu. Proovi uuesti.'}</span>}
      <button ref={fullscreen.button} className="directory-mall__fullscreen" type="button" onClick={() => void fullscreen.toggle()}
        aria-label={fullscreen.expanded ? 'Välju kaubamaja täisekraanivaatest' : 'Ava kaubamaja täisekraanivaade'} aria-pressed={fullscreen.expanded}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {fullscreen.expanded ? <path d="M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5" /> : <path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5" />}
        </svg>
      </button>
    </div>}
  </section>
}
