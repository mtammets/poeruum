import { useEffect, useState } from 'react'
import { publicAssetUrl } from '../../lib/publicAssetUrl'
import useChristmasWorld from './useChristmasWorld'
import useChristmasFullscreen from './useChristmasFullscreen'

export default function ChristmasBanner() {
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const { root, canvas, ready, soundEnabled, toggleSound } = useChristmasWorld(reducedMotion)
  const fullscreen = useChristmasFullscreen(root)

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setReducedMotion(preference.matches)
    preference.addEventListener('change', change)
    return () => preference.removeEventListener('change', change)
  }, [])

  return <section ref={root} className="christmas-world" aria-label="Jõuluvana viib päkapikuküla Poeruumi kingitöökojast saaniga kingitusi naaberküla kodudesse"
    data-motion={reducedMotion ? 'paused' : 'playing'} data-fullscreen={fullscreen.expanded ? 'true' : undefined}
    role={fullscreen.fallback ? 'dialog' : undefined} aria-modal={fullscreen.fallback ? true : undefined}>
    <picture className="christmas-world__poster" aria-hidden="true">
      <source media="(max-width: 640px)" srcSet={publicAssetUrl('/images/christmas/christmas-vitrine-poster-mobile.webp')} />
      <img src={publicAssetUrl('/images/christmas/christmas-vitrine-poster.webp')}
        width="1440" height="605" alt="" decoding="async" />
    </picture>
    <canvas ref={canvas} className="christmas-world__canvas" role="button" tabIndex={ready ? 0 : -1}
      aria-label={soundEnabled ? 'Lülita jõulumaa heli välja' : 'Lülita jõulumaa heli sisse'}
      aria-pressed={soundEnabled} aria-disabled={!ready} onClick={toggleSound}
      onKeyDown={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        if (!event.repeat) event.currentTarget.click()
      }} />
    <div className="christmas-world__grain" aria-hidden="true" />
    <div className="christmas-world__controls">
      <button ref={fullscreen.button} className="christmas-world__control christmas-world__fullscreen" type="button" onClick={() => void fullscreen.toggle()}
        aria-label={fullscreen.expanded ? 'Välju jõulumaa täisekraanivaatest' : 'Ava jõulumaa täisekraanivaade'} aria-pressed={fullscreen.expanded}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {fullscreen.expanded ? <path d="M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5" />
            : <path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5" />}
        </svg>
      </button>
    </div>
  </section>
}
