import { useEffect, useRef, useState } from 'react'
import { requireSupabase } from './lib/supabase'
import './adminStoreDirectory.css'
import './adminMallMusic.css'

type Track = { id: string; title: string; creator: string; duration: number }
type Job = { id: string; name: string; state: string; error: string | null; bytes: number; sent: number }
type Status = { name: string; revision: string; tracks: Track[]; jobs: Job[]; removed: { id: string; title: string }[];
  studioUrl: string; maxBytes: number; connectionError: string | null }
const duration = (value: number) => { const s = Math.max(0, Math.round(Number.isFinite(value) ? value : 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
async function request(path: string, options: RequestInit = {}) {
  const { data: { session } } = await requireSupabase().auth.getSession()
  if (!session) throw Error('Logi administraatorina sisse.')
  const response = await fetch('/api/admin/music' + path, { ...options, cache: 'no-store', credentials: 'omit',
    headers: { ...options.headers, Authorization: `Bearer ${session.access_token}` } })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw Error(body.error || 'Toiming ebaõnnestus. Proovi uuesti.')
  }
  return response
}
const jsonRequest = async (path: string, options?: RequestInit) => (await request(path, options)).json()

function PlayIcon({ paused }: { paused: boolean }) {
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{paused
    ? <path d="M8 5.7c0-.8.9-1.3 1.6-.9l10 6.3a1 1 0 0 1 0 1.8l-10 6.3c-.7.4-1.6-.1-1.6-.9V5.7Z" />
    : <><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></>}</svg>
}

export default function AdminMallMusic() {
  const [data, setData] = useState<Status | null>(null), [error, setError] = useState('')
  const [busy, setBusy] = useState(false), [uploading, setUploading] = useState(''), [notice, setNotice] = useState('')
  const [playing, setPlaying] = useState<string | null>(null), [previewLoading, setPreviewLoading] = useState<string | null>(null)
  const [paused, setPaused] = useState(true)
  const active = useRef(true), working = useRef(false), refreshing = useRef(false), player = useRef<HTMLAudioElement>(null)
  const preview = useRef<{ url?: string; controller?: AbortController; trackId?: string }>({}), files = useRef<HTMLInputElement>(null)
  const polling = useRef<AbortController | null>(null)
  const refreshIssue = useRef(false)

  function stopPreview() {
    preview.current.controller?.abort()
    player.current?.pause(); player.current?.removeAttribute('src'); player.current?.load()
    if (preview.current.url) URL.revokeObjectURL(preview.current.url)
    preview.current = {}; setPlaying(null); setPreviewLoading(null); setPaused(true)
  }
  async function refresh(clear = true) {
    if (refreshing.current) return
    refreshing.current = true
    const controller = new AbortController(); polling.current = controller
    try {
      const next = await jsonRequest('/status', { signal: controller.signal }) as Status
      if (active.current) {
        if (preview.current.trackId && !next.tracks.some(track => track.id === preview.current.trackId)) stopPreview()
        setData(next); if (clear || refreshIssue.current) setError(''); refreshIssue.current = false
      }
    } catch (e) { if (active.current && !controller.signal.aborted) { refreshIssue.current = true; setError(e instanceof Error ? e.message : 'Loendit ei saanud laadida.') } }
    finally { refreshing.current = false; if (polling.current === controller) polling.current = null }
  }
  useEffect(() => {
    active.current = true; void refresh()
    const timer = window.setInterval(() => { if (!document.hidden && !working.current) void refresh(false) }, 3000)
    const leaving = (event: BeforeUnloadEvent) => { if (working.current) event.preventDefault() }
    window.addEventListener('beforeunload', leaving)
    return () => { active.current = false; window.clearInterval(timer); window.removeEventListener('beforeunload', leaving); polling.current?.abort(); stopPreview() }
  }, [])
  async function act(work: () => Promise<unknown>) {
    if (working.current) return
    working.current = true; setBusy(true); setError(''); setNotice('')
    try { await work(); if (active.current) setNotice('Salvestatud') }
    catch (e) { if (active.current) setError(e instanceof Error ? e.message : 'Toiming ebaõnnestus.') }
    finally { working.current = false; if (active.current) { setBusy(false); await refresh(false) } }
  }
  async function listen(track: Track) {
    stopPreview(); const controller = new AbortController()
    preview.current = { controller, trackId: track.id }
    setPlaying(track.id); setPreviewLoading(track.id); setError('')
    try {
      const response = await request(`/tracks/${track.id}/audio`, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]) })
      const blob = await response.blob()
      if (controller.signal.aborted || !active.current || !player.current) return
      preview.current.url = URL.createObjectURL(blob); player.current.src = preview.current.url
      await player.current.play()
    } catch (e) { if (!controller.signal.aborted && active.current) { stopPreview(); setError(e instanceof Error ? e.message : 'Eelkuulamine ebaõnnestus.') } }
    finally { if (!controller.signal.aborted && active.current) setPreviewLoading(null) }
  }
  async function togglePreview(track: Track) {
    if (preview.current.trackId !== track.id) { void listen(track); return }
    const audio = player.current
    if (!audio || previewLoading) return
    const attempt = preview.current
    if (!audio.paused) audio.pause()
    else try { await audio.play() } catch {
      if (active.current && preview.current === attempt) { setError('Eelkuulamist ei saanud jätkata.'); stopPreview() }
    }
  }
  async function upload(selected: File[]) {
    if (!selected.length || !data) return
    if (selected.some(file => !/\.(mp3|wav|flac|ogg|m4a)$/i.test(file.name) || !file.size || file.size > data.maxBytes)) {
      setError('Vali MP3, WAV, FLAC, OGG või M4A helifailid, kuni 64 MiB faili kohta.'); return
    }
    await act(async () => {
      for (const file of selected) {
        setUploading(file.name)
        try { await jsonRequest('/uploads', { method: 'POST', headers: { 'x-filename': encodeURIComponent(file.name) }, body: file }) }
        finally { if (active.current) setUploading('') }
      }
    })
  }
  const jobs = data?.jobs.filter(j => !['cancelled', 'added'].includes(j.state)).slice(-15) ?? []
  return <section className="admin-directory mall-music" aria-labelledby="mall-music-title">
    <header className="admin-directory__header"><div><h2 id="mall-music-title">Muusika</h2>
      {data && <p>Siirus · {data.tracks.length} lugu · {duration(data.tracks.reduce((sum, t) => sum + t.duration, 0))}</p>}</div>
      <div className="mall-music__header-actions">
        <button type="button" disabled={busy} onClick={() => void refresh()}>Värskenda</button>
        {data && <a className="mall-music__studio" href={data.studioUrl} target="_blank" rel="noopener noreferrer">Ava Siirus <span aria-hidden="true">↗</span></a>}
      </div></header>
    {error && <p className="admin-directory__error" role="alert">{error}</p>}
    {data?.connectionError && <p className="admin-directory__error" role="alert">{data.connectionError}</p>}
    {!data && !error && <p role="status">Laadin esitusloendit…</p>}
    {data && <>
      <div className="mall-music__upload" onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault(); if (!busy) void upload(Array.from(event.dataTransfer.files))
      }}>
        <input ref={files} type="file" multiple accept=".mp3,.wav,.flac,.ogg,.m4a" disabled={busy} aria-label="Lisa helifailid"
          onChange={event => { const selected = Array.from(event.target.files ?? []); event.target.value = ''; void upload(selected) }} />
        <button className="admin-directory__save" type="button" disabled={busy} onClick={() => files.current?.click()}>Laadi lood üles</button>
        <span>{uploading ? `Laadin üles: ${uploading}` : 'MP3, WAV, FLAC, OGG, M4A · kuni 64 MiB'}</span>
      </div>
      {!data.tracks.length && <p className="admin-directory__empty">Esitusloend on tühi. Lisa esimene lugu.</p>}
      <ol className="mall-music__tracks" aria-label="Kaubamaja lood Siiruses">{data.tracks.map(track => <li key={track.id} data-current={playing === track.id ? 'true' : undefined}>
        <button className="mall-music__play" type="button" disabled={previewLoading === track.id} title="Faili eelkuulamine" aria-label={`${playing === track.id && !paused ? 'Peata eelkuulamine' : 'Kuula faili'}: ${track.title}`} onClick={() => void togglePreview(track)}>{previewLoading === track.id ? '…' : <PlayIcon paused={playing !== track.id || paused} />}</button>
        <div className="mall-music__track"><strong>{track.title}</strong><span>{track.creator} · {duration(track.duration)}</span></div>
        <div className="mall-music__actions">
          <button type="button" disabled={busy} onClick={() => void act(async () => {
            await jsonRequest(`/tracks/${track.id}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: data.revision }) })
            if (playing === track.id) stopPreview()
          })}>Eemalda</button>
        </div>
      </li>)}</ol>
      {jobs.length > 0 && <div className="mall-music__section"><h3>Lisamisel</h3><ul>{jobs.map(job => <li key={job.id}>
        <div className="mall-music__track"><strong>{job.name}</strong><span>{{ queued: 'Üleslaadimise ootel', uploading: 'Saadan töötlemisse…', processing: 'Töötlen heli…', added: 'Lisatud playlisti', failed: job.error ?? 'Üleslaadimine ebaõnnestus' }[job.state] ?? job.state}</span></div>
        {job.state === 'uploading' && <progress max={job.bytes} value={job.sent} aria-label={`Üleslaadimine: ${job.name}`} />}
        {job.state === 'failed' && <button type="button" disabled={busy} onClick={() => void act(() => jsonRequest(`/uploads/${job.id}/retry`, { method: 'POST' }))}>Proovi uuesti</button>}
        {!['added', 'failed'].includes(job.state) && <button type="button" disabled={busy} onClick={() => void act(() => jsonRequest(`/uploads/${job.id}`, { method: 'DELETE' }))}>Tühista</button>}
      </li>)}</ul></div>}
      {data.removed.length > 0 && <details className="mall-music__section"><summary>Eemaldatud lood ({data.removed.length})</summary><ul>{data.removed.map(track => <li key={track.id}>
        <strong>{track.title}</strong><button type="button" disabled={busy} onClick={() => void act(() => jsonRequest(`/tracks/${track.id}/restore`, { method: 'POST' }))}>Lisa tagasi</button>
      </li>)}</ul></details>}
    </>}
    <audio ref={player} hidden onEnded={stopPreview} onPlay={() => setPaused(false)} onPause={() => setPaused(true)}
      onError={() => { if (preview.current.url) { setError('Eelkuulamine katkes.'); stopPreview() } }} />
    <p className="mall-music__notice" role="status">{notice}</p>
  </section>
}
