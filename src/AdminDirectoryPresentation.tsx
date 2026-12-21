import { useEffect, useState } from 'react'
import { DirectoryPresentationConflict, loadDirectoryPresentation, saveDirectoryPresentation, type DirectoryPresentation, type DirectoryView } from './lib/directoryPresentation'
import './adminStoreDirectory.css'
import './adminDirectoryCampaign.css'

export default function AdminDirectoryPresentation() {
  const [saved, setSaved] = useState<DirectoryPresentation | null>(null)
  const [view, setView] = useState<DirectoryView>('standard')
  const [busy, setBusy] = useState(true)
  const [reload, setReload] = useState(0)
  const [conflict, setConflict] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const dirty = saved !== null && saved.view !== view
  const preview = new URL(import.meta.env.DEV ? '/' : 'https://kaubamaja.poeruum.ee/', window.location.href)
  if (import.meta.env.DEV) preview.searchParams.set('preview', 'kaubamaja')
  preview.searchParams.set('mall', view)
  preview.searchParams.set('theme', 'default')

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const timeout = window.setTimeout(() => controller.abort(), 5000)
    setBusy(true); setError(''); setNotice('')
    void loadDirectoryPresentation(controller.signal).then(settings => {
      if (active) { setSaved(settings); setView(settings.view); setConflict(false) }
    }).catch(cause => {
      if (active) { setSaved(null); setError(cause instanceof Error ? cause.message : 'Seadistust ei saanud laadida.') }
    }).finally(() => { window.clearTimeout(timeout); if (active) setBusy(false) })
    return () => { active = false; controller.abort(); window.clearTimeout(timeout) }
  }, [reload])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function save() {
    if (!saved || !dirty || busy || conflict) return
    setBusy(true); setError(''); setNotice('')
    try {
      const settings = await saveDirectoryPresentation({ view, revision: saved.revision })
      setSaved(settings); setView(settings.view); setNotice('Kaubamaja vaade on salvestatud.')
    } catch (cause) {
      setConflict(cause instanceof DirectoryPresentationConflict)
      setError(cause instanceof Error ? cause.message : 'Vaadet ei saanud salvestada.')
    } finally { setBusy(false) }
  }

  return <section className="admin-directory directory-campaign" aria-labelledby="directory-presentation-heading" aria-busy={busy}>
    <header className="admin-directory__header"><div><h2 id="directory-presentation-heading">Kaubamaja veebivaade</h2>
      <p>Vali kaubamaja avalehe kujundus. Päis, poed, tooted ja otsing jäävad mõlemas vaates alles.</p></div>
      <a href={preview.href} target="_blank" rel="noopener noreferrer">Ava vaate eelvaade ↗</a>
    </header>
    <form onSubmit={event => { event.preventDefault(); void save() }}>
      <fieldset className="directory-campaign__modes" disabled={busy || !saved || conflict}>
        <legend>Kaubamaja vaade</legend>
        {([
          ['standard', 'Tavavaade', 'Senine avaleht lugude ja tootevalikuga.'],
          ['3d', '3D-kaubamaja', 'Liikuv vaade lehe ülaosas. Helinupust saab käivitada taustamuusika ja täisekraaninupust avada suure vaate.'],
        ] as const).map(([value, title, hint]) => <label key={value}>
          <input type="radio" name="directory-presentation" value={value} checked={view === value}
            onChange={() => { setView(value); setError(''); setNotice('') }} />
          <span><strong>{title}</strong><small>{hint}</small></span>
        </label>)}
      </fieldset>
      <div className="admin-directory__actions">
        <button className="admin-directory__save" type="submit" disabled={busy || !dirty || conflict}>Salvesta vaade</button>
        <button type="button" disabled={busy} onClick={() => setReload(value => value + 1)}>Laadi salvestatud seadistus</button>
      </div>
    </form>
    {error && <p className="admin-directory__error" role="alert">{error}</p>}
    <p className="admin-directory__notice" role="status">{busy ? 'Laadin seadistust…' : notice || (dirty ? 'Muudatused on salvestamata.' : '')}</p>
    <p className="directory-campaign__hint">Kampaania kujundus ja ajastus jäävad eraldi. Aktiivne jõuluteema või Musta Rähni kampaania kasutab oma avalehte; kampaania lõppedes taastub siin valitud vaade. Muudatus jõuab avatud lehtedele kuni 30 sekundiga.</p>
  </section>
}
