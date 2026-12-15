/* global document */
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = [], writes = []
page.on('pageerror', e => errors.push(e.message))
const report = { settings: { scope: 'production', budget_usd: 20, included_gb: 0, rate_usd_gb: .15, alerts_enabled: true, radio_enabled: true, revision: 1 },
  totals: { listener_bytes: 120e9, source_bytes: 20e6, cache_hits: 90, cache_misses: 10 }, daily: [{ day: '2026-12-15', listener_bytes: 120e9, source_bytes: 20e6 }],
  alerts: [{ id: 'one', threshold: 80, cost_usd: 18, budget_usd: 20 }], cost_usd: 18, projected_cost_usd: 25, updated_at: new Date().toISOString() }
try {
  await page.route('**/__radio-admin', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta name="viewport" content="width=device-width"><div id="root"></div><script type="module">
    import RefreshRuntime from '/@react-refresh'; RefreshRuntime.injectIntoGlobalHook(window); window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;
    const {default: React}=await import('/node_modules/.vite/deps/react.js');const client=await import('/node_modules/.vite/deps/react-dom_client.js');const createRoot=client.createRoot??client.default.createRoot;const {default:Admin}=await import('/src/AdminMallRadioUsage.tsx');
    createRoot(document.querySelector('#root')).render(React.createElement(Admin));</script>` }))
  await page.route('**/rest/v1/rpc/admin_mall_radio_report', route => route.fulfill({ json: report }))
  await page.route('**/rest/v1/rpc/admin_save_mall_radio_settings', route => {
    const body = route.request().postDataJSON(); writes.push(body)
    return route.fulfill({ json: { ...report, settings: { ...report.settings, revision: 2, radio_enabled: body.radio } } })
  })
  await page.goto('http://127.0.0.1:5177/__radio-admin')
  await page.getByLabel('Kuueelarve (USD)').waitFor()
  assert.equal(await page.getByLabel('Kuueelarve (USD)').inputValue(), '20')
  assert.match(await page.locator('section').innerText(), /90%/)
  await page.getByLabel('Veebis saab heli kuulata').uncheck(); await page.getByRole('button', { name: 'Salvesta' }).click()
  await page.getByText('Seaded on salvestatud.', { exact: false }).waitFor()
  assert.equal(writes.length, 1); assert.equal(writes[0].budget, 20); assert.equal(writes[0].radio, false)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'Mobile report must not overflow')
  assert.deepEqual(errors, []); console.log('Admin cost UI: budget, cache ratio, warning, manual disable and mobile layout passed (mock RPC).')
} catch (error) { console.log(errors); throw error } finally { await browser.close() }
