import { useEffect, useRef } from 'react'
import tracks from './data/mallMusic.json'
import './adminMallMusic.css'

export default function AdminMallMusic() {
  const root = useRef<HTMLElement>(null)
  useEffect(() => {
    const node = root.current
    return () => { node?.querySelectorAll('audio').forEach(audio => audio.pause()) }
  }, [])
  return <section ref={root} className="admin-directory mall-music" aria-labelledby="mall-music-title">
    <header className="admin-directory__header"><div>
      <h2 id="mall-music-title">Kaubamaja taustamuusika</h2>
      <p>Need lood mängivad Kaubamajas järjest ja korduvad lõputult. Külastaja lülitab muusika ise helinupust sisse.</p>
    </div></header>
    <ol className="mall-music__tracks" aria-label="Kaubamaja esitusjärjekord">
      {tracks.map(track => <li key={track.id}>
        <div><strong>{track.title}</strong><span>{Math.floor(track.duration / 60)}:{String(Math.floor(track.duration % 60)).padStart(2, '0')}</span></div>
        <audio controls preload="none" src={track.src} aria-label={`Kuula: ${track.title}`}
          onPlay={event => { root.current?.querySelectorAll('audio').forEach(audio => { if (audio !== event.currentTarget) audio.pause() }) }} />
      </li>)}
    </ol>
    <p className="mall-music__hint">Siin kuulamine on eelkuulamine ega muuda külastajate muusikat.</p>
  </section>
}
