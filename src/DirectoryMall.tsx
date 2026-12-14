import { useEffect, useMemo, useRef, useState } from 'react'
import type { StoreDirectoryEntry } from '../shared/store-directory.mjs'
import type { MallActivity } from '../shared/mall-live-server.mjs'
import { publicMallCatalog } from './lib/directoryPresentation'
import './directoryMall.css'

const unavailable: MallActivity = { version: 1, state: 'unavailable', observedAt: null, hall: 0, stores: [] }

export default function DirectoryMall({ stores }: { stores: StoreDirectoryEntry[] }) {
  const root = useRef<HTMLElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [near, setNear] = useState(false)
  const [visible, setVisible] = useState(false)
  const [pageVisible, setPageVisible] = useState(!document.hidden)
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [activity, setActivity] = useState<MallActivity | null>(null)
  const catalog = useMemo(() => publicMallCatalog(stores), [stores])
  const mounted = near && catalog.length > 0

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
    const keyboard = (event: KeyboardEvent) => {
      if (event.target !== element || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code === 'Space') { event.preventDefault(); setPaused(value => !value) }
      if (event.key.toLowerCase() === 'f') {
        event.preventDefault()
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
        else void root.current?.requestFullscreen?.().catch(() => {})
      }
    }
    element?.addEventListener('keydown', keyboard)
    return () => {
      preload.disconnect(); viewport.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      preference.removeEventListener('change', motion)
      element?.removeEventListener('keydown', keyboard)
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
        const response = await fetch('/api/mall/live', { signal: controller.signal, credentials: 'omit' })
        if (!response.ok) throw Error('Live unavailable')
        const value = await response.json() as MallActivity
        if (!stopped) setActivity(value?.version === 1 && ['live', 'unavailable'].includes(value.state) ? value : unavailable)
      } catch {
        if (!stopped) setActivity(unavailable)
      } finally {
        window.clearTimeout(timeout); controller = null
        if (!stopped) timer = window.setTimeout(() => { void refresh() }, 10000 + Math.random() * 1000)
      }
    }
    void refresh()
    return () => { stopped = true; controller?.abort(); window.clearTimeout(timer) }
  }, [mounted, visible, pageVisible])

  useEffect(() => {
    if (!mounted) return
    const send = () => {
      const target = frame.current?.contentWindow
      target?.postMessage({ type: 'mall:catalog', stores: catalog }, window.location.origin)
      target?.postMessage({ type: 'mall:playback', active: visible && pageVisible, paused }, window.location.origin)
      target?.postMessage({ type: 'mall:activity', activity: activity ?? unavailable }, window.location.origin)
    }
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'mall:request-catalog') send()
      if (event.data?.type === 'mall:ready') setState('ready')
      if (event.data?.type === 'mall:error') setState('error')
    }
    window.addEventListener('message', receive); send()
    return () => window.removeEventListener('message', receive)
  }, [activity, catalog, mounted, pageVisible, paused, visible, attempt])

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
    data-state={state} data-live-state={activity?.state ?? 'connecting'}>
    {mounted && <iframe key={attempt} ref={frame} src="/kaubamaja3d/atrium/index.html" title="Poeruumi kaubamaja otsevaade"
      tabIndex={-1} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />}
  </section>
}
