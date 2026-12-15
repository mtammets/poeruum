import { expect, test, type Page } from '@playwright/test'
import { DEFAULT_LIFT_LED } from '../public/kaubamaja3d/atrium/lift-led-settings.js'

const root = 'http://poeruum.localhost:4174'
async function backend(page: Page) {
  let settings = { ...DEFAULT_LIFT_LED }
  let fail = false
  const saves: unknown[] = []
  const user = { id: '20000000-0000-4000-8000-000000000001', email: 'admin@example.invalid', aud: 'authenticated', role: 'authenticated', app_metadata: { role: 'admin' }, user_metadata: {}, created_at: '2026-09-01T00:00:00Z' }
  const access = [Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'), Buffer.from(JSON.stringify({ sub: user.id, aud: 'authenticated', role: 'authenticated', app_metadata: user.app_metadata, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'test-signature'].join('.')
  const session = { access_token: access, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
  await page.addInitScript(value => localStorage.setItem('sb-localhost-auth-token', JSON.stringify(value)), session)
  await page.route('**/__e2e_supabase/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data), headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } })
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } })
    if (path.endsWith('/auth/v1/token')) return json(session)
    if (path.endsWith('/auth/v1/user')) return json(user)
    if (path.endsWith('/platform_settings')) return json(null)
    if (path.endsWith('/rpc/get_mall_lift_led')) return json(settings)
    if (path.endsWith('/rpc/admin_set_mall_lift_led')) {
      const body = request.postDataJSON(); saves.push(body)
      if (fail) return json({ code: '40001' }, 409)
      settings = { ...body.settings, revision: settings.revision + 1 }
      return json(settings)
    }
    if (path.endsWith('/rpc/get_directory_campaign_v2')) return json({ theme: 'christmas', mode: 'off', startsAt: null, endsAt: null, revision: 0, serverNow: new Date().toISOString() })
    return json([])
  })
  return { saves, conflict: () => { fail = true } }
}

test('lift artwork and its brand can be saved independently, reloaded and switched off', async ({ page }) => {
  const api = await backend(page)
  await page.goto(`${root}/admin/kaubamaja?view=lift`)
  await expect(page.getByRole('radio', { name: /^Valgusskulptuur/ })).toBeChecked()
  await page.getByRole('radio', { name: /^Oma bränd/ }).check()
  await page.getByLabel('Brändi nimi', { exact: true }).fill('Uus bränd')
  await page.getByLabel('Sõnum', { exact: true }).fill('TULE ÜLES')
  await page.getByLabel('Veebiaadress', { exact: true }).fill('BRAND.EE')
  await page.getByRole('button', { name: 'Salvesta lifti kujundus', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Lifti kujundus on salvestatud.' })).toBeVisible()
  expect(api.saves).toEqual([{ settings: { ...DEFAULT_LIFT_LED, mode: 'brand', brandName: 'Uus bränd', message: 'TULE ÜLES', website: 'BRAND.EE' }, expected_revision: 0 }])
  await page.reload()
  await expect(page.getByLabel('Brändi nimi', { exact: true })).toHaveValue('Uus bränd')
  await page.getByRole('radio', { name: /^Väljas/ }).check()
  await page.getByRole('button', { name: 'Salvesta lifti kujundus', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Lifti kujundus on salvestatud.' })).toBeVisible()
  expect(api.saves[1]).toMatchObject({ settings: { mode: 'off', brandName: 'Uus bränd' }, expected_revision: 1 })
})

test('a stale edit preserves the draft and asks the admin to reload before saving', async ({ page }) => {
  const api = await backend(page)
  await page.goto(`${root}/admin/kaubamaja?view=lift`)
  await page.getByRole('radio', { name: /^Oma bränd/ }).check()
  api.conflict()
  await page.getByRole('button', { name: 'Salvesta lifti kujundus', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('vahepeal muutunud')
  await expect(page.getByRole('radio', { name: /^Oma bränd/ })).toBeChecked()
  await expect(page.getByRole('button', { name: 'Salvesta lifti kujundus', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Laadi salvestatud seadistus', exact: true }).click()
  await expect(page.getByRole('radio', { name: /^Valgusskulptuur/ })).toBeChecked()
})
