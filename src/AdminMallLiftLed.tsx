import { useEffect, useState } from 'react'
import { DEFAULT_LIFT_LED, LiftLedConflict, loadLiftLed, saveLiftLed, uploadLiftLogo, type LiftLedSettings } from './lib/mallLiftLed'
import './adminStoreDirectory.css'
import './adminDirectoryCampaign.css'
import './adminMallLiftLed.css'

export default function AdminMallLiftLed() {
  const [saved, setSaved] = useState<LiftLedSettings | null>(null)
  const [draft, setDraft] = useState<LiftLedSettings>({ ...DEFAULT_LIFT_LED })
  const [busy, setBusy] = useState(true), [reload, setReload] = useState(0)
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [conflict, setConflict] = useState(false)
  const dirty = saved !== null && JSON.stringify(saved) !== JSON.stringify(draft)
  useEffect(() => {
    const controller = new AbortController(), timeout = window.setTimeout(() => controller.abort(), 5000)
    let active = true
    setBusy(true); setError(''); setNotice('')
    void loadLiftLed(controller.signal).then(settings => {
      if (active) { setSaved(settings); setDraft(settings); setConflict(false) }
    }).catch(cause => { if (active) { setSaved(null); setError(cause instanceof Error ? cause.message : 'Laadimine ebaõnnestus.') } })
      .finally(() => { window.clearTimeout(timeout); if (active) setBusy(false) })
    return () => { active = false; controller.abort(); window.clearTimeout(timeout) }
  }, [reload])
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const change = (patch: Partial<LiftLedSettings>) => { setDraft(value => ({ ...value, ...patch })); setError(''); setNotice('') }
  async function save() {
    if (!saved || !dirty || busy || conflict) return
    setBusy(true); setError(''); setNotice('')
    try { const settings = await saveLiftLed(draft); setSaved(settings); setDraft(settings); setNotice('Lifti kujundus on salvestatud. Muudatus jõuab ekraanile kuni kahe minutiga.') }
    catch (cause) { setConflict(cause instanceof LiftLedConflict); setError(cause instanceof Error ? cause.message : 'Salvestamine ebaõnnestus.') }
    finally { setBusy(false) }
  }
  async function upload(file?: File) {
    if (!file) return
    setBusy(true); setError('')
    try { change({ logoUrl: await uploadLiftLogo(file) }) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Logo laadimine ebaõnnestus.') }
    finally { setBusy(false) }
  }
  return <section className="admin-directory directory-campaign lift-led-settings" aria-labelledby="lift-led-heading" aria-busy={busy}>
    <header className="admin-directory__header"><div><h2 id="lift-led-heading">Lifti LED</h2>
      <p>Läbipaistev valguskujundus ümber lifti. Vali ruumiline visuaal või lifti oma bränd.</p></div></header>
    <form onSubmit={event => { event.preventDefault(); void save() }}>
      <fieldset className="directory-campaign__modes" disabled={busy || !saved || conflict}>
        <legend>Lifti kujundus</legend>
        {([['visual', 'Valgusskulptuur', 'Rohelised ja pronksised paelad liiguvad katkematult ümber lifti.'], ['brand', 'Oma bränd', 'Sinu logo, värvid ja sõnum liikuva valgustausta peal.'], ['off', 'Väljas', 'Puhas klaaslift.']] as const).map(([mode, title, hint]) => <label key={mode}>
          <input type="radio" name="lift-led-mode" checked={draft.mode === mode} onChange={() => change({ mode })} />
          <span><strong>{title}</strong><small>{hint}</small></span>
        </label>)}
      </fieldset>
      {draft.mode === 'brand' && <fieldset className="directory-campaign__dates" disabled={busy || !saved || conflict}>
        <legend>Lifti bränd</legend>
        <label>Brändi nimi<input value={draft.brandName} maxLength={40} required onChange={event => change({ brandName: event.target.value })} /></label>
        <label>Sõnum<input value={draft.message} maxLength={60} required onChange={event => change({ message: event.target.value })} /></label>
        <label>Veebiaadress<input value={draft.website} maxLength={60} onChange={event => change({ website: event.target.value })} /></label>
        <div className="lift-led-settings__colors">
          <label>Põhivärv<input type="color" value={draft.primary} onChange={event => change({ primary: event.target.value })} /></label>
          <label>Aktsentvärv<input type="color" value={draft.accent} onChange={event => change({ accent: event.target.value })} /></label>
        </div>
        <label>Logo<input type="file" accept="image/png,image/webp,image/jpeg" onChange={event => { void upload(event.target.files?.[0]); event.target.value = '' }} /></label>
        {draft.logoUrl && <div className="lift-led-settings__logo"><img src={draft.logoUrl} alt="Valitud logo" /><button type="button" onClick={() => change({ logoUrl: '' })}>Eemalda logo</button></div>}
        <p>Kasuta lühikest sõnumit ja eelistatult läbipaistva taustaga logo. Logo värvid säilivad.</p>
      </fieldset>}
      <div className="admin-directory__actions">
        <button className="admin-directory__save" type="submit" disabled={busy || !dirty || conflict}>Salvesta lifti kujundus</button>
        <button type="button" disabled={busy} onClick={() => setReload(value => value + 1)}>Laadi salvestatud seadistus</button>
      </div>
    </form>
    {error && <p className="admin-directory__error" role="alert">{error}</p>}
    <p className="admin-directory__notice" role="status">{busy ? 'Laadin…' : notice || (dirty ? 'Muudatused on salvestamata.' : '')}</p>
    <p className="directory-campaign__hint">Salvestatud kujundus kehtib kaubamaja veebivaates ja Pi ekraanil. Akende reklaamikava ja lae kujundus on eraldi.</p>
  </section>
}
