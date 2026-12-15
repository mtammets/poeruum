import { useEffect, useState } from 'react'
import { requireSupabase } from './lib/supabase'
import './adminMallRadioUsage.css'

type Report = {
  settings: { scope: string; budget_usd: number; included_gb: number; rate_usd_gb: number; alerts_enabled: boolean; radio_enabled: boolean; revision: number }
  totals: Record<string, number>; daily: { day: string; listener_bytes: number; source_bytes: number }[]
  alerts: { id: string; threshold: number; cost_usd: number; budget_usd: number }[]
  cost_usd: number; projected_cost_usd: number | null; updated_at: string | null
}
const usd = (n: number) => new Intl.NumberFormat('et-EE', { style: 'currency', currency: 'USD' }).format(n)
const gb = (n = 0) => `${(n / 1e9).toLocaleString('et-EE', { maximumFractionDigits: 3 })} GB`

export default function AdminMallRadioUsage() {
  const [scope, setScope] = useState('production'), [report, setReport] = useState<Report | null>(null)
  const [budget, setBudget] = useState('20'), [included, setIncluded] = useState('0')
  const [alerts, setAlerts] = useState(true), [radio, setRadio] = useState(true)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  function apply(data: Report) { setReport(data); setBudget(String(data.settings.budget_usd)); setIncluded(String(data.settings.included_gb)); setAlerts(data.settings.alerts_enabled); setRadio(data.settings.radio_enabled) }
  useEffect(() => {
    const controller = new AbortController(); setBusy(true); setError(''); setReport(null)
    void requireSupabase().rpc('admin_mall_radio_report', { requested_scope: scope }).abortSignal(controller.signal).then(({ data, error }) => {
      if (controller.signal.aborted) return
      if (error || !data?.settings) setError('Raadio andmekasutust ei saanud laadida.')
      else apply(data as Report)
      setBusy(false)
    })
    return () => controller.abort()
  }, [scope, refresh])
  async function save() {
    if (!report || busy) return
    setBusy(true); setError(''); setNotice('')
    const { data, error } = await requireSupabase().rpc('admin_save_mall_radio_settings', {
      requested_scope: scope, budget: Number(budget), included: Number(included), alerts, radio,
      expected_revision: report.settings.revision,
    })
    if (error) setError(error.code === '40001' ? 'Seadeid on vahepeal muudetud. Värskenda vaadet.' : 'Seadeid ei saanud salvestada.')
    else { apply(data as Report); setNotice('Seaded on salvestatud. Veebiheli lüliti jõustub umbes 15 sekundi jooksul.') }
    setBusy(false)
  }
  const totals = report?.totals ?? {}, hits = totals.cache_hits || 0, misses = totals.cache_misses || 0
  return <section className="admin-directory mall-radio-usage" aria-labelledby="radio-usage-title" aria-busy={busy}>
    <header className="admin-directory__header"><div><h2 id="radio-usage-title">Live-heli andmekasutus</h2><p>Heli saatmise maht ja hinnanguline kulu jooksval kuul.</p></div>
      <button type="button" disabled={busy} onClick={() => setRefresh(n => n + 1)}>Värskenda</button></header>
    <label className="mall-radio-usage__scope">Keskkond <select value={scope} onChange={e => setScope(e.target.value)}><option value="production">Avalik veeb</option><option value="development">Kohalik arendus</option></select></label>
    {error && <p className="admin-directory__error" role="alert">{error}</p>}
    {report && <>
      <dl className="mall-radio-usage__numbers">
        <div><dt>Kuulajatele saadetud heli</dt><dd>{gb(totals.listener_bytes)}</dd></div>
        <div><dt>Siirusest toodud heli</dt><dd>{gb(totals.source_bytes)}</dd></div>
        <div><dt>Vahemälust teenindatud päringud</dt><dd>{hits + misses ? `${Math.round(hits / (hits + misses) * 100)}%` : '—'}</dd></div>
        <div><dt>Hinnanguline kulu</dt><dd>{usd(report.cost_usd)}</dd></div>
      </dl>
      <p>Kuueelarve {usd(report.settings.budget_usd)}. {report.projected_cost_usd === null ? 'Prognoos tekib pärast kolme päeva mõõtmist.' : `Kuu prognoos: ${usd(report.projected_cost_usd)}.`}</p>
      <p className="mall-radio-usage__hint">Hoiatused kuvatakse siin ja lubatud admini seadmetele saadetakse märguanne. Seadme valikut saad muuta admini seadetes.</p>
      <p className="mall-radio-usage__hint">Arvutus hõlmab heli ja selle olekuandmeid hinnaga {usd(report.settings.rate_usd_gb)} / GB. Vaba mahu väärtus 0 annab ettevaatliku hinnangu. Tegelik arve sõltub ka ülejäänud teenuste liiklusest, paketi vabast mahust ja maksudest.</p>
      {report.projected_cost_usd !== null && report.projected_cost_usd > report.settings.budget_usd && <p className="mall-radio-usage__alert" role="status">Praeguse kasutustempo jätkumisel võib kuu eelarve ületada.</p>}
      {report.alerts.map(a => <p role="status" className="mall-radio-usage__alert" key={a.id}>Kuueelarvest on saavutatud {a.threshold}%: {usd(a.cost_usd)} / {usd(a.budget_usd)}.</p>)}
      <form onSubmit={e => { e.preventDefault(); void save() }}><fieldset disabled={busy}>
        <legend>Kulude hoiatused ja veebiheli</legend>
        <label>Kuueelarve (USD)<input type="number" min="1" max="100000" step="0.01" required value={budget} onChange={e => setBudget(e.target.value)} /></label>
        <label>Live-helile arvestatud vaba maht (GB)<input type="number" min="0" step="0.001" required value={included} onChange={e => setIncluded(e.target.value)} /></label>
        <label><input type="checkbox" checked={alerts} onChange={e => setAlerts(e.target.checked)} /> Hoiata 50%, 80% ja 100% juures</label>
        <label><input type="checkbox" checked={radio} onChange={e => setRadio(e.target.checked)} /> Veebis saab heli kuulata</label>
        <p>Hoiatus ei peata heli. Veebiheli väljalülitamine jätab live-pildi ja Pi raadio tööle.</p>
        <button type="submit" className="admin-directory__save">Salvesta</button>
      </fieldset></form>
      <p role="status">{notice}</p>
      {report.daily.length > 0 && <table><caption>Andmekasutus päevade kaupa</caption><thead><tr><th>Päev</th><th>Kuulajatele</th><th>Siirusest</th></tr></thead><tbody>{report.daily.map(d => <tr key={d.day}><th>{d.day}</th><td>{gb(d.listener_bytes)}</td><td>{gb(d.source_bytes)}</td></tr>)}</tbody></table>}
      <p className="mall-radio-usage__hint">{report.updated_at ? `Viimane mõõtmine: ${new Date(report.updated_at).toLocaleString('et-EE')}.` : 'Selles keskkonnas pole veel heliliiklust mõõdetud.'} Lähtevoo tõrkeid: {totals.source_errors || 0}.</p>
    </>}
  </section>
}
