/* global window, document, location */
import assert from 'node:assert/strict'
import { assertMallGeometry } from './assert-mall-geometry.mjs'
import { readFile, mkdir, writeFile, readdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const origin = process.env.MALL_CHECK_ORIGIN || 'http://kaubamaja.localhost:5177'
const baseline = JSON.parse(await readFile('scripts/fixtures/mall-pi-layout.json'))
const source = await readFile('public/kaubamaja3d/atrium/mall.js', 'utf8')
// Read-only layout access and camera positioning exist only in this test browser.
const hook = `
const {shopFootprint:auditFootprint}=await import('./mall-shell.js');
window.__buildingAudit={get geometry(){const slots=new Map(layout.shops.map(s=>[s.id,s.slot]));return{
 rooms:layout.shops.map(s=>({slot:s.slot,x:s.x,z:s.z,angle:s.angle,width:s.width,depth:s.depth,wing:s.wing,footprint:auditFootprint(s)})),
 wings:layout.wings,floors:layout.floors,walls:layout.shell.walls.map(w=>({...w,shopId:slots.get(w.shopId)??w.shopId})),
 upperDecks:layout.upper.decks,upperRailings:layout.upper.railings};},
 async shot(shot){manual=true;await stage.prime(shot);stage.setShot(shot);}};`
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = [], report = { errors }
try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  await context.route('**/functions/v1/**', r => r.fulfill({ json: { ok: true } }))
  await context.route('**/kaubamaja3d/atrium/mall.js', r => r.fulfill({ contentType: 'text/javascript', body: source + hook }))
  await context.addInitScript(() => window.addEventListener('message', e => {
    if (e.data?.type === 'mall:catalog') window.__testCatalog = e.data.stores
  }))
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message))
  const ready = async () => {
    await page.locator('.directory-mall[data-state=ready]').waitFor({ timeout: 60000 })
    const frame = page.frames().find(f => f.url().includes('/kaubamaja3d/atrium/'))
    await frame.waitForFunction(() => window.__buildingAudit)
    return frame
  }
  const assertGeometry = async frame => {
    const actual = await frame.evaluate(() => window.__buildingAudit.geometry)
    assertMallGeometry(actual, baseline)
  }
  await mkdir('output/mall-layout-repair', { recursive: true })
  await page.goto(`${origin}/?theme=default&mall=3d`)
  let frame = await ready(); await assertGeometry(frame)
  report.rooms = await frame.evaluate(() => ({ all: window.__atrium.state.shops, open: window.__atrium.state.openShops }))
  assert.deepEqual(report.rooms, { all: 14, open: 6 })
  const catalog = await frame.evaluate(() => window.__testCatalog)
  report.samples = []
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(1000)
    report.samples.push(await frame.evaluate(() => ({ fps: window.__atrium.state.fps, p95: window.__atrium.timing.p95 })))
  }
  await page.screenshot({ path: 'output/mall-layout-repair/desktop.png' })
  for (const [label, stores] of [['reversed', catalog.toReversed()], ['hidden', []], ['restored', catalog]]) {
    await page.evaluate(stores => document.querySelector('.directory-mall iframe').contentWindow.postMessage({ type: 'mall:catalog', stores }, location.origin), stores)
    await frame.waitForFunction(count => window.__atrium.state.openShops === count, stores.length, { timeout: 30000 })
    await assertGeometry(frame)
    report[label] = true
  }
  await page.locator('.directory-mall').focus(); await page.keyboard.press('f')
  await page.waitForFunction(() => !!document.fullscreenElement)
  for (const [name, shot] of [
    ['info', { id: 'check:info', x: 1.6, z: -10.5, height: 2.55, offset: [0, 1.3, 18], perspective: true, fov: 57, hidePortal: true }],
    ['upper', { id: 'check:upper', x: 20, z: -6, height: 6, offset: [19, 23, 20], width: 39, hidePortal: true }],
  ]) {
    await frame.evaluate(shot => window.__buildingAudit.shot(shot), shot)
    await frame.waitForFunction(id => window.__atrium.state.shot === id, shot.id)
    await page.waitForTimeout(300)
    await page.locator('.directory-mall iframe').screenshot({ path: `output/mall-layout-repair/${name}.png` })
  }
  await page.keyboard.press('Escape')
  await context.route('**/api/mall/building', r => r.abort())
  await context.route('**/api/mall/live', r => r.abort())
  await page.reload(); frame = await ready(); await assertGeometry(frame)
  report.initialSourceOutageKeepsBuilding = true
  await context.unroute('**/api/mall/building'); await context.unroute('**/api/mall/live')
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload(); frame = await ready(); await assertGeometry(frame)
  await page.screenshot({ path: 'output/mall-layout-repair/mobile.png' }); report.mobileGeometry = true
  const building = await (await context.request.get(`${origin}/api/mall/building`)).json()
  report.buildingBytes = JSON.stringify(building).length
  const bindings = JSON.parse(await readFile('shared/mall-building-bindings.json'))
  const privateIds = building.rooms.filter(r => !r.storeId).map(r => bindings[r.id]).filter(Boolean)
  for (const id of privateIds) assert.ok(!JSON.stringify(building).includes(id))
  const privateFile = await context.request.get(`${origin}/shared/mall-building-bindings.json`)
  const privateBody = await privateFile.text()
  for (const id of privateIds) assert.ok(!privateBody.includes(id), 'Server-only room binding served as a public file')
  for (const name of await readdir('dist/assets')) if (name.endsWith('.js')) {
    const code = await readFile(`dist/assets/${name}`, 'utf8')
    for (const id of privateIds) assert.ok(!code.includes(id), 'Draft binding leaked into client bundle')
  }
  report.privateBindingsStayOnServer = true
  assert.deepEqual(errors, [])
  await writeFile('output/mall-layout-repair/verification.json', JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
} finally { await browser.close() }
