import { expect, test, type Page } from '@playwright/test'

const root = 'http://poeruum.localhost:4174'
async function backend(page: Page) {
  let settings = { view: 'standard', revision: 0 }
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
    if (path.endsWith('/rpc/get_directory_presentation')) return json(settings)
    if (path.endsWith('/rpc/admin_set_directory_presentation')) {
      const body = request.postDataJSON(); saves.push(body)
      if (fail) return json({ code: '40001' }, 409)
      settings = { view: body.next_view, revision: settings.revision + 1 }
      return json(settings)
    }
    if (path.endsWith('/rpc/get_directory_campaign_v2')) return json({ theme: 'christmas', mode: 'off', startsAt: null, endsAt: null, revision: 0, serverNow: new Date().toISOString() })
    return json([])
  })
  return { saves, conflict: () => { fail = true } }
}

test('admin can switch the website view, reload it and restore the standard view', async ({ page }) => {
  const api = await backend(page)
  await page.goto(`${root}/admin/kaubamaja?view=presentation`)
  await expect(page.getByRole('radio', { name: /^Tavavaade/ })).toBeChecked()
  await page.getByRole('radio', { name: /^3D-kaubamaja/ }).check()
  await expect(page.getByRole('link', { name: /Ava vaate eelvaade/ })).toHaveAttribute('href', /mall=3d/)
  await page.getByRole('button', { name: 'Salvesta vaade', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Kaubamaja vaade on salvestatud.' })).toBeVisible()
  expect(api.saves).toEqual([{ next_view: '3d', expected_revision: 0 }])
  await page.reload()
  await expect(page.getByRole('radio', { name: /^3D-kaubamaja/ })).toBeChecked()
  await page.getByRole('radio', { name: /^Tavavaade/ }).check()
  await page.getByRole('button', { name: 'Salvesta vaade', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Kaubamaja vaade on salvestatud.' })).toBeVisible()
  expect(api.saves[1]).toEqual({ next_view: 'standard', expected_revision: 1 })
})

test('a concurrent admin edit cannot silently overwrite the saved view', async ({ page }) => {
  const api = await backend(page)
  await page.goto(`${root}/admin/kaubamaja?view=presentation`)
  await page.getByRole('radio', { name: /^3D-kaubamaja/ }).check()
  api.conflict()
  await page.getByRole('button', { name: 'Salvesta vaade', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('vahepeal muutunud')
  await expect(page.getByRole('radio', { name: /^3D-kaubamaja/ })).toBeChecked()
  await expect(page.getByRole('button', { name: 'Salvesta vaade', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Laadi salvestatud seadistus', exact: true }).click()
  await expect(page.getByRole('radio', { name: /^Tavavaade/ })).toBeChecked()
})
