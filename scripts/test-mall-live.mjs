import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { test } from 'node:test'
import { aggregateMallActivity, createMallLiveService, serveMallLive } from '../shared/mall-live-server.mjs'
import { LivePopulation } from '../public/kaubamaja3d/atrium/live-population.js'

const instant = Date.parse('2026-12-14T20:00:00Z')
const scene = (now = instant) => ({ server_time: new Date(now).toISOString(), stores: [
  { id: 'public-store', status: 'open', name: 'Avalik pood' },
  { id: 'private-store', status: 'construction', name: 'Private draft' },
], events: [{ session: 'secret-session' }], visitors: [
  { id: 'private-visitor-a', active: true, store_id: null, seen_at: new Date(now).toISOString() },
  { id: 'private-visitor-b', active: true, store_id: 'public-store', product_id: 'private-product-view', seen_at: new Date(now).toISOString() },
] })

test('public response contains only active counts and no visitor, product, support or draft data', () => {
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
