import { useEffect, useRef, useState } from 'react'
import { requireSupabase } from './lib/supabase'
import './adminStoreDirectory.css'
import './adminMallMusic.css'

type Track = { id: string; title: string; creator: string; duration: number }
type Job = { id: string; name: string; state: string; error: string | null; bytes: number; sent: number }
type Status = { name: string; revision: string; tracks: Track[]; jobs: Job[]; removed: { id: string; title: string }[];
  options: { shuffle: boolean; repeat: boolean }; maxBytes: number; connectionError: string | null }
const duration = (value: number) => { const s = Math.round(value); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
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

export default function AdminMallMusic() {
  const [data, setData] = useState<Status | null>(null), [error, setError] = useState('')
  const [busy, setBusy] = useState(false), [uploading, setUploading] = useState(''), [notice, setNotice] = useState('')
  const [playing, setPlaying] = useState<string | null>(null), [previewLoading, setPreviewLoading] = useState<string | null>(null)
  const active = useRef(true), working = useRef(false), refreshing = useRef(false), player = useRef<HTMLAudioElement>(null)
  const preview = useRef<{ url?: string; controller?: AbortController }>({}), files = useRef<HTMLInputElement>(null)
  const polling = useRef<AbortController | null>(null)
  const refreshIssue = useRef(false)

  function stopPreview() {
    preview.current.controller?.abort()
    player.current?.pause(); player.current?.removeAttribute('src'); player.current?.load()
    if (preview.current.url) URL.revokeObjectURL(preview.current.url)
    preview.current = {}; setPlaying(null); setPreviewLoading(null)
  }
  async function refresh(clear = true) {
    if (refreshing.current) return
    refreshing.current = true
    const controller = new AbortController(); polling.current = controller
    try {
      const next = await jsonRequest('/status', { signal: controller.signal }) as Status
      if (active.current) { setData(next); if (clear || refreshIssue.current) setError(''); refreshIssue.current = false }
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
    if (playing === track.id) { stopPreview(); return }
    stopPreview(); const controller = new AbortController(); preview.current.controller = controller; setPreviewLoading(track.id)
    try {
      const response = await request(`/tracks/${track.id}/audio`, { signal: controller.signal })
      const blob = await response.blob()
      if (controller.signal.aborted || !active.current || !player.current) return
      preview.current.url = URL.createObjectURL(blob); player.current.src = preview.current.url
      await player.current.play(); setPlaying(track.id)
    } catch (e) { if (!controller.signal.aborted && active.current) setError(e instanceof Error ? e.message : 'Eelkuulamine ebaõnnestus.') }
    finally { if (!controller.signal.aborted && active.current) setPreviewLoading(null) }
  }
  function arrange(trackIds: string[], options = data!.options) {
    const before = data!
    return act(async () => {
      setData({ ...before, options })
      try { await jsonRequest('/playlist', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: before.revision, trackIds, options }) }) }
      catch (error) { if (active.current) setData(before); throw error }
    })
  }
  function move(index: number, step: number) {
    const ids = data!.tracks.map(t => t.id); [ids[index], ids[index + step]] = [ids[index + step], ids[index]]
    void arrange(ids)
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
  const jobs = data?.jobs.filter(j => j.state !== 'cancelled').slice(-15) ?? []
  return <section className="admin-directory mall-music" aria-labelledby="mall-music-title">
    <header className="admin-directory__header"><div><h2 id="mall-music-title">Muusika</h2>
      {data && <p>{data.name} · {data.tracks.length} lugu · {duration(data.tracks.reduce((sum, t) => sum + t.duration, 0))}</p>}</div>
      <button type="button" disabled={busy} onClick={() => void refresh()}>Värskenda</button></header>
    {error && <p className="admin-directory__error" role="alert">{error}</p>}
    {data?.connectionError && <p className="admin-directory__error" role="alert">{data.connectionError}</p>}
    {!data && !error && <p role="status">Laadin playlisti…</p>}
    {data && <>
      <div className="mall-music__upload" onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault(); if (!busy) void upload(Array.from(event.dataTransfer.files))
      }}>
        <input ref={files} type="file" multiple accept=".mp3,.wav,.flac,.ogg,.m4a" disabled={busy} aria-label="Lisa helifailid"
          onChange={event => { const selected = Array.from(event.target.files ?? []); event.target.value = ''; void upload(selected) }} />
        <button type="button" disabled={busy} onClick={() => files.current?.click()}>Lisa lood</button>
        <span>{uploading ? `Laadin üles: ${uploading}` : 'MP3, WAV, FLAC, OGG, M4A · kuni 64 MiB'}</span>
      </div>
      <fieldset className="mall-music__options" disabled={busy}><legend>Esitus</legend>
        <label><input type="checkbox" checked={data.options.shuffle} onChange={event => void arrange(data.tracks.map(t => t.id), { ...data.options, shuffle: event.target.checked })} /> Juhuslik järjekord</label>
        <label><input type="checkbox" checked={data.options.repeat} onChange={event => void arrange(data.tracks.map(t => t.id), { ...data.options, repeat: event.target.checked })} /> Korda playlisti</label>
      </fieldset>
      {!data.tracks.length && <p>Playlist on tühi.</p>}
      <ol className="mall-music__tracks">{data.tracks.map((track, index) => <li key={track.id}>
        <button className="mall-music__play" type="button" disabled={previewLoading === track.id} aria-label={`${playing === track.id ? 'Peata' : 'Kuula'} ${track.title}`} onClick={() => void listen(track)}>{previewLoading === track.id ? '…' : playing === track.id ? 'Ⅱ' : '▶'}</button>
        <div className="mall-music__track"><strong>{track.title}</strong><span>{track.creator} · {duration(track.duration)}</span></div>
        <div className="mall-music__actions">
          <button type="button" disabled={busy || data.options.shuffle || index === 0} title={data.options.shuffle ? 'Lülita juhuslik järjekord välja' : 'Liiguta üles'} aria-label={`Liiguta üles: ${track.title}`} onClick={() => move(index, -1)}>↑</button>
          <button type="button" disabled={busy || data.options.shuffle || index === data.tracks.length - 1} title={data.options.shuffle ? 'Lülita juhuslik järjekord välja' : 'Liiguta alla'} aria-label={`Liiguta alla: ${track.title}`} onClick={() => move(index, 1)}>↓</button>
          <button type="button" disabled={busy} onClick={() => void act(async () => {
            await jsonRequest(`/tracks/${track.id}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: data.revision }) })
            if (playing === track.id) stopPreview()
          })}>Eemalda</button>
        </div>
      </li>)}</ol>
      {jobs.length > 0 && <div className="mall-music__section"><h3>Üleslaadimised</h3><ul>{jobs.map(job => <li key={job.id}>
        <div className="mall-music__track"><strong>{job.name}</strong><span>{{ queued: 'Üleslaadimise ootel', uploading: 'Saadan töötlemisse…', processing: 'Töötlen heli…', added: 'Lisatud playlisti', failed: job.error ?? 'Üleslaadimine ebaõnnestus' }[job.state] ?? job.state}</span></div>
        {job.state === 'uploading' && <progress max={job.bytes} value={job.sent} aria-label={`Üleslaadimine: ${job.name}`} />}
        {job.state === 'failed' && <button type="button" disabled={busy} onClick={() => void act(() => jsonRequest(`/uploads/${job.id}/retry`, { method: 'POST' }))}>Proovi uuesti</button>}
        {!['added', 'failed'].includes(job.state) && <button type="button" disabled={busy} onClick={() => void act(() => jsonRequest(`/uploads/${job.id}`, { method: 'DELETE' }))}>Tühista</button>}
      </li>)}</ul></div>}
      {data.removed.length > 0 && <details className="mall-music__section"><summary>Eemaldatud lood ({data.removed.length})</summary><ul>{data.removed.map(track => <li key={track.id}>
        <strong>{track.title}</strong><button type="button" disabled={busy} onClick={() => void act(() => jsonRequest(`/tracks/${track.id}/restore`, { method: 'POST' }))}>Lisa tagasi</button>
      </li>)}</ul></details>}
    </>}
    <audio ref={player} hidden onEnded={stopPreview} onError={() => { if (playing) { setError('Eelkuulamine katkes.'); stopPreview() } }} />
    <p className="mall-music__notice" role="status">{notice}</p>
  </section>
}
