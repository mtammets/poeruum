import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { test } from 'node:test'
import { aggregateMallActivity, createMallVisitProjector, createMallLiveService, createPublicMallLiveService, serveMallLive } from '../shared/mall-live-server.mjs'
import { LivePopulation } from '../public/kaubamaja3d/atrium/live-population.js'
import { MallSimulation } from '../public/kaubamaja3d/atrium/mall-simulation.js'
import { makeLayout } from '../public/kaubamaja3d/atrium/mall-layout.js'

const instant = Date.parse('2026-12-14T20:00:00Z')

test('development without a display credential shares the real public visitor feed and keeps anonymous identities', async () => {
  let time = instant, reads = 0
  const visitor = { id: 'web-visit:0123456789abcdef01234567', store_id: null, product_id: null }
  const live = createPublicMallLiveService({ now: () => time, fetchSnapshot: async (url, options) => {
    reads++
    assert.equal(url, 'https://kaubamaja.poeruum.ee/api/mall/live')
    assert.equal(options.method, 'GET'); assert.equal(options.body, undefined)
    assert.equal(options.headers.Authorization, undefined)
    return { ok: true, json: async () => ({ version: 1, state: 'live', observedAt: new Date(time).toISOString(), hall: 1, stores: [], visitors: [{ ...visitor }] }) }
  } })
  const all = await Promise.all(Array.from({ length: 20 }, () => live.get()))
  assert.equal(reads, 1); assert.ok(all.every(value => value.visitors[0].id === visitor.id))
  time += 1499; await live.get(); assert.equal(reads, 1)
  time++; visitor.store_id = 'shop'; visitor.product_id = 'cup'
  assert.equal((await live.get()).visitors[0].product_id, 'cup'); assert.equal(reads, 2)
})

test('public feed failure clears stale visits while the last valid building remains available', async () => {
  let time = instant, fail = false
  const building = { version: 1, rooms: [{ id: 'room-0', storeId: 'shop' }] }
  const live = createPublicMallLiveService({ now: () => time, fetchSnapshot: async url => {
    if (fail) throw Error('Offline')
    return { ok: true, json: async () => url.endsWith('/building') ? building :
      { version: 1, state: 'live', hall: 1, stores: [], visitors: [{ id: 'web-visit:test' }] } }
  } })
  assert.equal((await live.get()).visitors.length, 1); assert.deepEqual(await live.getBuilding(), building)
  fail = true; time += 60001
  assert.deepEqual(await live.get(), { version: 1, state: 'unavailable', observedAt: null, hall: 0, stores: [], visitors: [] })
  assert.deepEqual(await live.getBuilding(), building)
  fail = false; time += 1500; assert.equal((await live.get()).state, 'live')
})

test('invalid and unsuccessful public snapshots cannot be presented as live', async () => {
  for (const response of [{ ok: false }, { ok: true, json: async () => ({ version: 1, state: 'live' }) }]) {
    const live = createPublicMallLiveService({ fetchSnapshot: async () => response })
    assert.equal((await live.get()).state, 'unavailable')
  }
})

const scene = (now = instant) => ({ server_time: new Date(now).toISOString(), stores: [
  { id: 'public-store', status: 'open', name: 'Avalik pood' },
  { id: 'private-store', status: 'construction', name: 'Private draft' },
], events: [{ session: 'secret-session' }], visitors: [
  { id: 'private-visitor-a', active: true, store_id: null, seen_at: new Date(now).toISOString() },
  { id: 'private-visitor-b', active: true, store_id: 'public-store', product_id: 'private-product-view', seen_at: new Date(now).toISOString() },
] })

test('aggregate response contains only active counts and no visitor, product, support or draft data', () => {
  const raw = scene()
  raw.visitors.push(
    raw.visitors[0],
    { ...raw.visitors[0], id: 'support-visitor', support_active: true },
    { ...raw.visitors[0], id: 'left-visitor', active: false },
    { ...raw.visitors[0], id: 'expired-visitor', seen_at: new Date(instant - 76000).toISOString() },
    { ...raw.visitors[0], id: 'draft-visitor', store_id: 'private-store' },
  )
  const result = aggregateMallActivity(raw, instant)
  assert.deepEqual(result, { version: 1, state: 'live', observedAt: new Date(instant).toISOString(), hall: 1, stores: [{ id: 'public-store', count: 1 }] })
  assert.ok(!/private|secret|support|product|visitor/i.test(JSON.stringify(result)))
})

const productScene = (product, now = instant) => ({
  server_time: new Date(now).toISOString(), events: [],
  stores: [{ id: 'shop', status: 'open', products: [{ id: 'cup', name: 'Tass' }, { id: 'vase', name: 'Vaas' }] }],
  visitors: [{ id: 'source-shopper', active: true, store_id: 'shop', product_id: product, device_type: 'mobile',
    entered_at: new Date(instant).toISOString(), activity_at: new Date(now).toISOString(), seen_at: new Date(now).toISOString() }],
})

test('public visits follow published products while excluding source identities, devices and unrelated products', () => {
  const project = createMallVisitProjector(), raw = productScene('cup')
  const first = project(raw, instant).visitors[0]
  assert.match(first.id, /^web-visit:[a-f0-9]{24}$/)
  assert.equal(first.product_id, 'cup')
  assert.equal(first.device_type, null)
  raw.stores.push({ id: 'other-shop', status: 'open', products: [{ id: 'other-product' }] })
  raw.stores.push({ id: 'draft-shop', status: 'construction', products: [{ id: 'draft-product' }] })
  for (const product of ['vase', 'hidden-product', 'other-product', 'draft-product', null]) {
    raw.visitors[0].product_id = product
    const next = project(raw, instant).visitors[0]
    assert.equal(next.id, first.id)
    assert.equal(next.product_id, product === 'vase' ? 'vase' : null)
  }
  raw.visitors[0].store_id = null
  raw.visitors[0].product_id = 'cup'
  assert.equal(project(raw, instant).visitors[0].product_id, null)
  raw.visitors.push({ ...raw.visitors[0], id: 'source-support', support_active: true })
  raw.visitors.push({ ...raw.visitors[0], id: 'source-draft', store_id: 'draft-shop' })
  const result = project(raw, instant)
  assert.equal(result.visitors.length, 1)
  assert.ok(!/source-|mobile|hidden-product|other-product|draft-/.test(JSON.stringify([first, result])))
})

test('public product changes refresh within 1.5 seconds and share one source read across viewers', async () => {
  let now = instant, reads = 0, product = 'cup'
  const service = createMallLiveService({ visits: true, now: () => now, readScene: async () => {
    reads++; return productScene(product, now)
  } })
  const server = createServer((req, res) => { void serveMallLive(req, res, service) })
  server.listen(0, '127.0.0.1'); await once(server, 'listening')
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/mall/live`
    const response = await fetch(url), first = await response.json()
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.equal(first.visitors[0].product_id, 'cup')
    product = 'vase'; now += 1499
    await service.get(); assert.equal(reads, 1)
    now++
    const snapshots = await Promise.all(Array.from({ length: 1000 }, () => service.get()))
    assert.equal(reads, 2)
    assert.ok(snapshots.every(snapshot => snapshot.visitors[0].product_id === 'vase'))
    const next = await fetch(url, { headers: { 'If-None-Match': response.headers.get('etag') } })
    assert.equal(next.status, 200)
    assert.equal(next.headers.get('cache-control'), 'private, no-store')
    const visitor = (await next.json()).visitors[0]
    assert.equal(visitor.id, first.visitors[0].id)
    assert.equal(visitor.product_id, 'vase')
    assert.equal(visitor.device_type, null)
  } finally { server.close(); await once(server, 'close') }
})

test('public visits walk the same actor to the current product on arrival and after a product change', () => {
  const project = createMallVisitProjector(), population = new LivePopulation()
  const layout = makeLayout(productScene('cup').stores), simulation = new MallSimulation(layout)
  const allowed = new Set(['shop']); let now = instant, actorId
  const feed = product => {
    population.update(project(productScene(product, now), now), now, allowed)
    simulation.observe({ server_time: new Date(now).toISOString(), stores: layout.shops, events: [], visitors: population.visitors(now) })
  }
  for (const product of ['cup', 'vase']) {
    feed(product)
    let arrived = false
    for (let step = 0; step < 70 * 30 && !arrived; step++) {
      now += 1000 / 30
      if (step % 45 === 0) feed(product)
      simulation.advance(1 / 30, now)
      const actor = simulation.people[0]
      actorId ??= actor?.id
      if (actor) assert.equal(actor.id, actorId)
      arrived = actor?.phase === 'in_store' && actor.focusProduct?.product.id === product
    }
    assert.ok(arrived, `The public visitor reached ${product}`)
    assert.equal(simulation.people.length, 1)
    const actor = simulation.actors.get(actorId), spot = layout.shops[0].gallery.find(frame => frame.product.id === product).spot
    assert.ok(Math.hypot(actor.x - spot.x, actor.z - spot.z) < .25)
  }
  feed(null)
  assert.equal(simulation.actors.get(actorId).focusProduct, null)
})

test('stale, invalid and disconnected sources cannot masquerade as live', () => {
  for (const raw of [null, {}, { ...scene(), state: 'offline' }, scene(instant - 36000), scene(instant + 6000)]) {
    assert.deepEqual(aggregateMallActivity(raw, instant), { version: 1, state: 'unavailable', observedAt: null, hall: 0, stores: [] })
  }
})

test('1000 simultaneous viewers share one source read per refresh', async () => {
  let time = instant, reads = 0
  const service = createMallLiveService({ now: () => time, readScene: async () => { reads++; return scene(time) } })
  const results = await Promise.all(Array.from({ length: 1000 }, () => service.get()))
  assert.equal(reads, 1)
  assert.ok(results.every(result => result === results[0]))
  time += 9999
  await service.get(); assert.equal(reads, 1)
  time++
  await Promise.all(Array.from({ length: 1000 }, () => service.get()))
  assert.equal(reads, 2)
})

test('source failures clear stale activity, back off and recover without exposing exceptions', async () => {
  let time = instant, fail = false, reads = 0
  const service = createMallLiveService({ now: () => time, readScene: async () => {
    reads++; if (fail) throw Error('private credential must never reach client'); return scene(time)
  } })
  assert.equal((await service.get()).state, 'live')
  fail = true; time += 10000
  const offline = await service.get()
  assert.equal(offline.state, 'unavailable'); assert.equal(offline.hall, 0)
  assert.ok(!JSON.stringify(offline).includes('credential'))
  time += 19999; await service.get(); assert.equal(reads, 2)
  fail = false; time++
  assert.equal((await service.get()).state, 'live'); assert.equal(reads, 3)
})

test('HTTP endpoint supports cached GET, HEAD and ETag, and never accepts writes', async () => {
  const service = createMallLiveService({ now: () => instant, readScene: async () => scene() })
  const server = createServer((req, res) => { void serveMallLive(req, res, service) })
  server.listen(0, '127.0.0.1'); await once(server, 'listening')
  const url = `http://127.0.0.1:${server.address().port}/api/mall/live`
  try {
    const response = await fetch(url), etag = response.headers.get('etag')
    assert.equal(response.status, 200); assert.equal((await response.json()).hall, 1)
    assert.match(response.headers.get('cache-control'), /s-maxage=10/)
    assert.equal((await fetch(url, { headers: { 'If-None-Match': etag } })).status, 304)
    assert.equal(await (await fetch(url, { method: 'HEAD' })).text(), '')
    assert.equal((await fetch(url, { method: 'POST' })).status, 405)
    assert.equal(service.diagnostics.reads, 1)
  } finally { server.close(); await once(server, 'close') }
})

const activity = (hall, stores = [], now = instant) => ({ version: 1, state: 'live', observedAt: new Date(now).toISOString(), hall, stores })
test('an empty live mall produces no invented visitors', () => {
  const population = new LivePopulation()
  population.update(activity(0), instant, new Set(['shop']))
  assert.deepEqual(population.visitors(instant), [])
  assert.equal(population.live, true)
})

test('live counts change visual destinations without duplicating people or leaking source identities', () => {
  const population = new LivePopulation(), shops = new Set(['shop'])
  population.update(activity(3), instant, shops)
  const first = population.visitors(instant), ids = first.map(person => person.id)
  assert.equal(first.filter(person => person.active).length, 3)
  population.update(activity(1, [{ id: 'shop', count: 2 }], instant + 10000), instant + 10000, shops)
  const moved = population.visitors(instant + 10000)
  assert.deepEqual(moved.map(person => person.id), ids)
  assert.equal(moved.filter(person => person.store_id === 'shop').length, 2)
  assert.ok(moved.every(person => person.product_id === null))
  population.update(activity(0, [], instant + 20000), instant + 20000, shops)
  assert.ok(population.visitors(instant + 20000).every(person => !person.active))
})

test('large crowds stay bounded and old/offline activity retires naturally', () => {
  const population = new LivePopulation(), shops = new Set(['shop'])
  population.update(activity(10000, [{ id: 'shop', count: 10000 }, { id: 'hidden-shop', count: 10000 }]), instant, shops)
  assert.equal(population.count, 24)
  assert.equal(population.visitors(instant).filter(person => person.store_id === 'shop').length, 12)
  assert.ok(population.visitors(instant + 36000).every(person => !person.active))
  assert.equal(population.live, false)
  population.update(activity(2, [], instant + 40000), instant + 40000, shops)
  assert.equal(population.count, 2)
  assert.equal(population.rows.length, 24)
  population.update({ version: 1, state: 'unavailable' }, instant + 41000, shops)
  assert.equal(population.count, 0)
})
