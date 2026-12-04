import { useEffect } from 'react'
import { Brand } from './Brand'
import { applySeoMetadata } from './lib/seo'
import './unsubscribe.css'

// Previously sent messages still link here. Outreach has stopped for everyone;
// no token, personal data or database access is needed to honour those links.
export default function UnsubscribeNotice() {
  useEffect(() => {
    applySeoMetadata({
      title: 'Tutvustuskirjade saatmine on lõpetatud — Poeruum',
      description: 'Poeruum ei saada enam automaatseid ettevõtete tutvustuskirju.',
      canonicalUrl: 'https://poeruum.ee/loobu/',
      noIndex: true,
    })
  }, [])

  return <main className="unsubscribe-page">
    <a className="unsubscribe-page__brand" href="/" aria-label="Poeruumi avaleht"><Brand /></a>
    <section>
      <div className="unsubscribe-page__mark is-success" aria-hidden="true">✓</div>
      <span>Kirjadest loobumine</span>
      <h1>Tutvustuskirjade saatmine on lõpetatud</h1>
      <p>Poeruum ei saada enam automaatseid ettevõtete tutvustuskirju. Sa ei pea loobumiseks midagi tegema.</p>
      <a href="/">Tagasi Poeruumi avalehele</a>
    </section>
    <footer>Animaator OÜ · info@poeruum.ee</footer>
  </main>
}
