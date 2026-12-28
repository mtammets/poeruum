/* global window, document, getComputedStyle */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { loadEnv } from 'vite'
import ts from 'typescript'

// Test the production build against local fixtures. All application/API requests
// stay local; fonts may be read publicly. No accounts, orders or analytics writes.
const root = process.cwd()
const apiOrigin = loadEnv('production', root, 'VITE_').VITE_SUPABASE_URL?.replace(/\/$/, '')
assert.ok(apiOrigin, 'Build with VITE_SUPABASE_URL before running this check')
const baseline = process.env.SEO_BASELINE_DIR
const output = path.resolve(process.env.SEO_TEST_OUTPUT || 'output/seo-preservation')
await mkdir(output, { recursive: true })
const temporary = await mkdtemp(path.join(tmpdir(), 'poeruum-public-seo-'))
const image = await readFile('public/images/kaubamaja-example-art-beach.webp')
const imageUrl = `${apiOrigin}/storage/v1/object/public/product-images/seo-fixture/cup/master.webp`
const variants = Object.fromEntries([['thumb', 480], ['medium', 960], ['large', 1600], ['master', 2400]].map(([size, width]) =>
  [size, { url: imageUrl.replace('master.webp', `${size}.webp`), width, height: width }]))
const product = { id: '00000000-0000-4000-8000-000000000001', name: 'Keraamiline tass', slug: 'keraamiline-tass',
  description: 'Käsitsi valmistatud keraamiline tass. '.repeat(8).trim(), price: 24, sale_price: 20, stock: 5,
  image_url: imageUrl, gallery: [imageUrl], alt: 'Keraamiline tass', search_visible: true, one_of_a_kind: false,
  image_variants: { [imageUrl]: { variants, width: 2400, height: 2400 } } }
const products = [{ ...product, id: '00000000-0000-4000-8000-000000000003', slug: 'esimene-toode', name: 'Esimene toode' }, product]
const store = { id: '00000000-0000-4000-8000-000000000002', name: 'Näidispood', slug: 'seo-fixture', is_published: true,
  payment_provider: 'stripe', payment_status: 'connected', shipping: ['omniva'],
  settings: { editableStoreName: 'Näidispood', storeDescription: 'Olemasoleva poe tutvustus.', storeTheme: 'paper',
    storeAccent: '#e5f25a', autoSwipeEnabled: false, sellerType: 'company', businessName: 'Näidispood OÜ', contactEmail: 'info@example.invalid',
    registryCode: '12345678', businessAddress: 'Näidisaadress 1, Tallinn',
    returnsText: 'Tagastada saab 14 päeva jooksul.', deliverySettings: { parcelProviders: {
      omniva: { enabled: true, price: 2.9 }, dpd: { enabled: false, price: 2.9 }, smartposti: { enabled: false, price: 2.9 } },
      courierEnabled: false, courierPrice: 4.9, pickupEnabled: false, pickupAddress: '', freeShippingFrom: 50 } } }
const seoStore = { store_id: store.id, store_name: store.name, store_slug: store.slug,
  primary_hostname: `${store.slug}.poeruum.ee`, store_description: store.settings.storeDescription,
  settings: store.settings, products, url_history: [{ old_slug: 'vana-tass', new_slug: product.slug, status: 'redirect' }] }
const homepageSettings = { homepage_store_ids: [store.id], seo_title: 'Poeruum – loo Eesti e-pood 10 minutiga',
  seo_description: 'Loo professionaalne e-pood umbes 10 minutiga.', search_indexing_enabled: true }
const campaign = { theme: 'christmas', mode: 'off', startsAt: null, endsAt: null, revision: 1, serverNow: new Date().toISOString() }
let published = true, publicDataOffline = false, presentation = 'standard'
const backend = createServer(async (req, res) => {
  const url = new URL(req.url, apiOrigin)
  let raw = ''
  for await (const chunk of req) raw += chunk
  const input = raw ? JSON.parse(raw) : {}
  if (url.pathname.startsWith('/storage/')) {
    res.writeHead(200, { 'Content-Type': 'image/webp', 'Access-Control-Allow-Origin': '*' }); res.end(image); return
  }
  if (publicDataOffline && /\/(?:public_storefronts|platform_settings)\b/.test(url.pathname)) { res.writeHead(503); res.end(); return }
  let data = []
  const rpc = url.pathname.split('/').at(-1)
  if (rpc === 'storefront_seo_catalog') data = published ? [seoStore] : []
  else if (rpc === 'storefront_seo_document') data = input.requested_slug === store.slug ? seoStore : null
  else if (rpc === 'closed_storefront_branding') data = !published ? { name: store.name, withdrawalSlug: store.slug, theme: 'paper', accent: '#e5f25a' } : null
  else if (rpc === 'resolve_store_slug_for_hostname') data = input.requested_hostname === 'fixture.example.invalid' ? store.slug : null
  else if (rpc === 'public_storefronts') data = published ? [store] : []
  else if (rpc === 'products') data = published ? products : []
  else if (rpc === 'platform_settings') data = [homepageSettings]
  else if (rpc === 'get_directory_campaign_v2') data = campaign
  else if (rpc === 'get_directory_presentation') data = { view: presentation, revision: 1 }
  else if (url.pathname.startsWith('/functions/')) data = { accepted: false }
  if (req.headers.accept?.includes('vnd.pgrst.object') && Array.isArray(data)) data = data[0] ?? null
  res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' })
  res.end(JSON.stringify(data))
})
await new Promise(resolve => backend.listen(0, '127.0.0.1', resolve))
const backendUrl = `http://127.0.0.1:${backend.address().port}`
const preload = path.join(temporary, 'fetch.mjs')
await writeFile(preload, `const original = globalThis.fetch;
globalThis.fetch = (input, init) => original(String(input).replace(process.env.SEO_FIXTURE_ORIGIN, process.env.SEO_FIXTURE_BACKEND), init);
Math.random = () => 0.5;
`)
const servers = []
let browser
const results = []
const seoModule = ts.transpileModule(await readFile('src/lib/seo.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
}).outputText
async function startServer(cwd) {
  const probe = createServer()
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve))
  const port = probe.address().port
  await new Promise(resolve => probe.close(resolve))
  const child = spawn(process.execPath, ['--import', preload, 'server.mjs'], { cwd,
    env: { ...process.env, PORT: String(port), VITE_SUPABASE_URL: apiOrigin, VITE_SUPABASE_PUBLISHABLE_KEY: 'test-only',
      SEO_FIXTURE_ORIGIN: apiOrigin, SEO_FIXTURE_BACKEND: backendUrl }, stdio: ['ignore', 'pipe', 'pipe'] })
  servers.push(child)
  let errors = ''
  child.stderr.on('data', value => { errors += value })
  await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(() => { throw Error(errors) })])
  return `http://127.0.0.1:${port}`
}
const graphFrom = html => JSON.parse(html.match(/<script type="application\/ld\+json" data-poeruum-structured-data[^>]*>(.*?)<\/script>/s)?.[1] || 'null')
async function snapshot(context, origin, name, url, viewport, verify) {
  await context.route('**/*', async route => {
    const request = route.request(), target = new URL(request.url())
    if (/\.(?:mp3|wav|m4a|ogg|aac)(?:$|\?)/i.test(target.href)) return route.abort()
    let destination
    if (target.origin === apiOrigin) destination = backendUrl + target.pathname + target.search
    else if (target.hostname.endsWith('poeruum.ee')) destination = origin + target.pathname + target.search
    else if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(target.hostname)) return route.continue()
    else return route.abort()
    const response = await fetch(destination, { method: request.method(), body: request.postDataBuffer() || undefined,
      headers: { 'X-Forwarded-Host': target.host, Accept: request.headers().accept || '*/*', 'Content-Type': request.headers()['content-type'] || 'application/json' }, redirect: 'manual' })
    const headers = Object.fromEntries(response.headers)
    delete headers['content-length']; delete headers['transfer-encoding']; delete headers['content-encoding']
    await route.fulfill({ status: response.status, headers, body: Buffer.from(await response.arrayBuffer()) })
  })
  await context.routeWebSocket('**/*', socket => socket.close())
  await context.addInitScript(() => {
    Math.random = () => 0.5
    window.__seoShifts = []
    new PerformanceObserver(list => window.__seoShifts.push(...list.getEntries().filter(entry => !entry.hadRecentInput).map(entry => entry.value)))
      .observe({ type: 'layout-shift', buffered: true })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200)
  const initialGraph = graphFrom(await response.text())
  if (name === 'homepage') {
    await page.locator('.platform-stores__card').waitFor()
    await page.frameLocator('iframe.platform-phone__frame').locator('.product-details h1').waitFor()
  } else if (name === 'product') {
    await page.locator('.product-details h1').waitFor()
    await page.locator('.storefront-loading.is-leaving').waitFor({ state: 'attached' })
  } else {
    await page.locator('.store-directory__card').first().waitFor()
    for (const card of await page.locator('.store-directory__card,.store-directory__product').all()) await card.scrollIntoViewIfNeeded()
    await page.waitForFunction(() => [...document.querySelectorAll('.store-directory__card img,.store-directory__product img')]
      .every(image => image.complete && image.naturalWidth > 0))
    await page.evaluate(() => window.scrollTo(0, 0))
  }
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(1000)
  for (const frame of page.frames()) await frame.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' }).catch(() => {})
  const geometry = await page.evaluate(() => [...document.querySelectorAll('h1,h2,.platform-hero,.platform-stores,.platform-pricing,.platform-testimonials,.platform-faq,.product-details,.product-stage,.product-price,.product-details__buy,.store-directory__card')].map(element => {
    const bounds = element.getBoundingClientRect(), style = getComputedStyle(element)
    return { tag: element.tagName, class: element.className, text: element.matches('h1,h2') ? element.textContent : null,
      x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height, color: style.color, background: style.backgroundColor, font: style.font }
  }))
  const text = await page.locator('main').first().innerText()
  const graph = await page.locator('script[data-poeruum-structured-data]').evaluateAll(nodes => nodes.map(node => JSON.parse(node.textContent)))
  const cls = await page.evaluate(() => window.__seoShifts.reduce((sum, value) => sum + value, 0))
  const label = `${verify ? 'after' : 'before'}-${name}-${viewport.width}`
  await page.screenshot({ path: path.join(output, label + '.png'), fullPage: true })
  if (verify) {
    assert.deepEqual(errors, [], `${label}: browser errors`)
    if (name === 'product') {
      assert.equal(await page.locator('.product-description').textContent(), product.description)
      assert.deepEqual(graph, [initialGraph], 'Product schema must survive client startup unchanged')
      await page.locator('.product-details__buy').click()
      const cart = page.getByRole('dialog', { name: 'Ostukorv' })
      await cart.waitFor().catch(async error => {
        await writeFile(path.join(output, label + '-failure.json'), JSON.stringify({ errors, text: await page.locator('body').innerText() }, null, 2))
        await page.screenshot({ path: path.join(output, label + '-failure.png'), fullPage: true })
        throw error
      })
      assert.ok((await cart.innerText()).includes(product.name), 'Buying adds the product to the existing cart')
    } else if (name === 'homepage') {
      assert.ok(graph[0]['@graph'].some(item => item['@type'] === 'SoftwareApplication'))
      const faq = page.locator('details[data-analytics-label="requirements"]')
      await faq.locator('summary').click()
      assert.equal(await faq.evaluate(element => element.open), true)
      await page.getByRole('button', { name: 'Vaata veel 7 küsimust' }).click()
      assert.equal(await page.locator('#faq-more').isVisible(), true)
      await context.route('**/__seo-metadata-test.js', route => route.fulfill({ contentType: 'application/javascript', body: seoModule }))
      const metadataChecks = await page.evaluate(async () => {
        const { applySeoMetadata } = await import('/__seo-metadata-test.js')
        const metadata = { title: document.title, description: 'Test', canonicalUrl: document.querySelector('link[rel="canonical"]').href }
        const scripts = () => [...document.querySelectorAll('script[data-poeruum-structured-data]')].map(node => node.textContent).join('')
        const original = scripts()
        applySeoMetadata(metadata)
        const preserved = scripts() === original && original.length > 0
        applySeoMetadata({ ...metadata, canonicalUrl: metadata.canonicalUrl + 'test/' })
        const clearedOnNavigation = scripts() === ''
        applySeoMetadata({ ...metadata, structuredData: { '@type': 'WebSite' } })
        applySeoMetadata({ ...metadata, structuredData: null })
        const clearedExplicitly = scripts() === ''
        applySeoMetadata({ ...metadata, structuredData: { '@type': 'WebSite' } })
        applySeoMetadata({ ...metadata, noIndex: true })
        return { preserved, clearedOnNavigation, clearedExplicitly, clearedForPrivatePage: scripts() === '' }
      })
      assert.deepEqual(metadataChecks, { preserved: true, clearedOnNavigation: true, clearedExplicitly: true, clearedForPrivatePage: true })
    } else {
      assert.equal(graph[0].isPartOf.url, 'https://kaubamaja.poeruum.ee/')
      assert.ok(await page.locator('img[srcset]').count(), 'Uploaded responsive image variants reach the directory')
    }
  }
  results.push({ label, viewport, cls, errors, geometry, text, graph })
  await context.close()
}
try {
  const after = await startServer(root)
  const visit = async (host, route = '/', method = 'GET') => {
    const response = await fetch(after + route, { headers: { 'X-Forwarded-Host': host }, method, redirect: 'manual' })
    return { status: response.status, headers: response.headers, body: await response.text() }
  }
  const home = await visit('poeruum.ee')
  assert.equal(home.status, 200)
  assert.match(home.body, /class="platform-pricing"/)
  assert.match(home.body, /id="poeruum-homepage-showcase"/)
  const productPage = await visit(`${store.slug}.poeruum.ee`, `/toode/${product.slug}/`)
  assert.equal(productPage.status, 200)
  assert.ok(productPage.body.includes(product.description))
  assert.match(productPage.body, /class="product-description"/)
  assert.ok(productPage.body.includes(imageUrl))
  assert.equal(graphFrom(productPage.body).offers.shippingDetails.shippingRate.value, '2.90')
  for (const route of ['/puuduv-leht', '/toode/puuduv/', '/toode/a/b/', '/robots.txt/puudub']) {
    const missing = await visit(`${store.slug}.poeruum.ee`, route)
    assert.equal(missing.status, 404, route)
    assert.match(missing.headers.get('x-robots-tag'), /noindex/)
  }
  assert.equal((await visit(`${store.slug}.poeruum.ee`, `/toode/${product.slug}?utm_source=test`)).headers.get('location'), `/toode/${product.slug}/?utm_source=test`)
  assert.equal((await visit(`${store.slug}.poeruum.ee`, '/toode/vana-tass/?utm_source=test')).headers.get('location'), `https://${store.slug}.poeruum.ee/toode/${product.slug}/?utm_source=test`)
  assert.equal((await visit('poeruum.ee', `/p/${store.slug}/toode/${product.slug}/?utm_source=test`)).headers.get('location'), `https://${store.slug}.poeruum.ee/toode/${product.slug}/?utm_source=test`)
  assert.equal((await visit('poeruum.ee', '/kasutustingimused?utm_source=test')).headers.get('location'), '/kasutustingimused/?utm_source=test')
  assert.equal((await visit('kaubamaja.poeruum.ee', '/toode/vana-toode/?utm_source=test&utm_campaign=seo')).headers.get('location'), 'https://urgits.poeruum.ee/toode/vana-toode/?utm_source=test&utm_campaign=seo')
  assert.equal((await visit(`${store.slug}.poeruum.ee`, `/toode/${product.slug}/`, 'HEAD')).body, '')
  publicDataOffline = true
  assert.equal((await visit('poeruum.ee')).status, 200, 'A temporary showcase failure must preserve the homepage')
  assert.equal((await visit(`${store.slug}.poeruum.ee`)).status, 200, 'The previous storefront fallback must remain available')
  publicDataOffline = false
  published = false
  const closed = await visit(`${store.slug}.poeruum.ee`, `/toode/${product.slug}/`)
  assert.match(closed.body, /Pood on hetkel suletud/)
  assert.ok(!closed.body.includes(product.description))
  assert.ok(!closed.body.includes('poeruum-public-store'))
  published = true
  console.log('Public SEO HTTP: complete HTML, schema, redirects, 404, HEAD, failure fallback and fresh closure passed.')
  browser = await chromium.launch({ headless: true })
  const before = baseline ? await startServer(path.resolve(baseline)) : null
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    for (const [name, url] of [['homepage', 'https://poeruum.ee/'], ['product', `https://${store.slug}.poeruum.ee/toode/${product.slug}/`], ['directory', 'https://kaubamaja.poeruum.ee/']]) {
      if (process.env.SEO_TEST_PAGES && !process.env.SEO_TEST_PAGES.split(',').includes(name)) continue
      for (const [origin, verify] of [...(before ? [[before, false]] : []), [after, true]]) {
        const context = await browser.newContext({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block' })
        await snapshot(context, origin, name, url, viewport, verify)
        console.log(`${verify ? 'After' : 'Before'} ${name} ${viewport.width}: captured and checked.`)
      }
      if (before) {
        const [old, current] = results.slice(-2)
        assert.equal(current.text, old.text, `${name}: visible copy must be identical`)
        assert.deepEqual(current.geometry, old.geometry, `${name}: layout and computed styles must be identical`)
      }
    }
  }
  await writeFile(path.join(output, 'verification.json'), JSON.stringify(results, null, 2))
  console.log('Public SEO browser: desktop/mobile content, layout, schema, FAQ and cart passed.')
} finally {
  await writeFile(path.join(output, 'verification-progress.json'), JSON.stringify(results, null, 2))
  await browser?.close()
  for (const child of servers) {
    if (child.exitCode === null) { child.kill('SIGTERM'); await once(child, 'exit') }
  }
  await new Promise(resolve => backend.close(resolve))
  await rm(temporary, { recursive: true, force: true })
}
