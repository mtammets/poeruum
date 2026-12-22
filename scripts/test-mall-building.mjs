import assert from 'node:assert/strict'
import { assertMallGeometry } from './assert-mall-geometry.mjs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { test } from 'node:test'
import plan from '../public/kaubamaja3d/atrium/building-plan.json' with { type: 'json' }
import bindings from '../shared/mall-building-bindings.json' with { type: 'json' }
import { makeBuildingLayout, validBuilding } from '../public/kaubamaja3d/atrium/mall-building.js'
import { clearPath, route, walkable } from '../public/kaubamaja3d/atrium/mall-layout.js'
import { shopFootprint } from '../public/kaubamaja3d/atrium/mall-shell.js'
import { upperRoute } from '../public/kaubamaja3d/atrium/mall-upper-layout.js'
import { UpperTours } from '../public/kaubamaja3d/atrium/mall-upper-simulation.js'
import { createMallBuildingProjector, createMallLiveService, serveMallBuilding } from '../shared/mall-live-server.mjs'

const baseline = JSON.parse(await readFile(new URL('./fixtures/mall-pi-layout.json', import.meta.url)))
const counts = [1, 1, 1, 25, 2, 1, 0, 1, 0, 0, 0, 1, 1, 0]
test('older browsers can construct the building without Array.prototype.toSorted', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Array.prototype, 'toSorted'), before = JSON.stringify(plan)
  let layout
  try {
    Object.defineProperty(Array.prototype, 'toSorted', { configurable: true, value: undefined })
    layout = makeBuildingLayout(plan, [])
  } finally {
    if (descriptor) Object.defineProperty(Array.prototype, 'toSorted', descriptor)
    else delete Array.prototype.toSorted
  }
  assert.equal(layout.shops.length, plan.rooms.length)
  assert.equal(JSON.stringify(plan), before, 'Sorting must not mutate the source plan')
})
const publicCatalog = () => plan.rooms.filter(r => r.storeId).map(r => ({
  id: r.storeId, slug: r.role || `tenant-${r.slot}`, name: `Pood ${r.slot}`, status: 'open', logo: null,
  product_count: counts[r.slot], products: Array.from({ length: counts[r.slot] }, (_, i) => ({ id: `p-${r.slot}-${i}`, name: 'Toode', image: null })),
}))
const source = () => plan.rooms.map(r => ({ id: bindings[r.id], slug: r.role || `private-slug-${r.slot}`,
  name: r.storeId ? 'Public' : 'Private draft name', status: r.storeId ? 'open' : 'construction',
  product_count: counts[r.slot], products: [] }))
const geometry = l => {
  const slots = new Map(l.shops.map(s => [s.id, s.slot]))
  return {
    rooms: l.shops.map(s => ({ slot: s.slot, x: s.x, z: s.z, angle: s.angle, width: s.width, depth: s.depth, wing: s.wing, footprint: shopFootprint(s) })),
    wings: l.wings, floors: l.floors, walls: l.shell.walls.map(w => ({ ...w, shopId: slots.get(w.shopId) ?? w.shopId })),
    upperDecks: l.upper.decks, upperRailings: l.upper.railings,
  }
}
const assertPiGeometry = layout => {
  assertMallGeometry(geometry(layout), baseline)
}

test('website keeps the audited Pi rooms, walls, corridors and upper floors', () => {
  const layout = makeBuildingLayout(plan, publicCatalog())
  assert.equal(layout.shops.length, 14)
  assert.equal(layout.shops.filter(s => s.status === 'open').length, 6)
  assertPiGeometry(layout)
  const start = { x: 0, z: 7, radius: .56 }
  for (const goal of [{ x: 0, z: -22 }, { x: 30, z: 0 }, { x: -30, z: 0 }, ...layout.info.places, ...layout.shops.filter(s => s.status === 'open').map(s => s.inside)]) {
    assert.ok(route(layout, start, goal).length, JSON.stringify(goal))
  }
  for (const goal of layout.upper.stops) assert.ok(upperRoute(layout.upper, layout.upper.handoff, goal).length, goal.id)
})

test('hiding all tenants, reordering and growing the product catalogue do not rebuild the floor plan', () => {
  const catalog = publicCatalog()
  for (const variant of [[], catalog.toReversed(), catalog.slice(1), catalog.map(s => ({ ...s, product_count: 80, products: Array.from({ length: 80 }, (_, i) => ({ id: `p-${i}` })) }))]) {
    const layout = makeBuildingLayout(plan, variant)
    assertPiGeometry(layout)
    for (const shop of layout.shops.filter(s => s.status === 'open')) for (const frame of shop.gallery) {
      assert.ok(walkable(layout, frame.spot.x, frame.spot.z, .56), `Product outside room ${shop.slot}`)
    }
  }
  const hidden = makeBuildingLayout(plan, [])
  assert.ok(hidden.shops.every(s => s.status === 'construction' && !s.name && !s.logo && !s.products.length))
})

test('the reception staff area is enclosed while service places and both public passages stay reachable', () => {
  const layout = makeBuildingLayout(plan, publicCatalog()), radius = .64
  for (const [x, z] of [[4, -13.6], [7.8, -14.5], [8.65, -14.2], [6, -12.1]]) {
    assert.equal(walkable(layout, x, z, radius), false, `Staff area ${x}, ${z}`)
    assert.equal(route(layout, { x: 0, z: 7, radius }, { x, z }).length, 0)
  }
  for (const point of [...layout.info.places, ...layout.info.queue]) {
    assert.ok(walkable(layout, point.x, point.z, radius), point.id)
    assert.ok(route(layout, { x: 0, z: 7, radius }, point).length, point.id)
  }
  for (const x of [1.5, 10.5]) for (let z = -9; z >= -14.5; z -= .5) assert.ok(walkable(layout, x, z, radius))
  const from = { x: 1.5, z: -13.5, radius }, to = { x: 10.5, z: -13.5 }
  assert.equal(clearPath(layout, from, to, radius), false)
  const path = route(layout, from, to)
  assert.ok(path.length && path.some(p => p.z > -10.4), 'The public route passes in front of the desk')
})

test('a gallery visitor reaches the east balcony instead of waiting at the escalator', () => {
  const layout = makeBuildingLayout(plan, publicCatalog())
  const actor = { ...layout.upper.handoff, id: 'test-visitor', seed: 123, scale: 1.46, radius: .56, angle: 0, walked: 0, visitedStops: {}, floorHeight: layout.upper.floor }
  const sim = { layout, time: 0, people: [actor], ambientObstacles: [], onMoment() {}, cafe: { leave() {} } }
  const tours = new UpperTours(sim); tours.arrive(actor, { after: null })
  for (let i = 0; i < 60 * 30 && !actor.visitedStops['upper:east-balcony']; i++) { sim.time += 1 / 30; tours.step(actor, 1 / 30, [actor]) }
  assert.equal(actor.visitedStops['upper:east-balcony'], 1)
  assert.ok(actor.walked > 10)
})

test('the shared Pi source exports anonymous draft geometry and retains rooms across source changes', () => {
  const project = createMallBuildingProjector(), stores = source(), first = project(stores)
  assert.deepEqual(first, plan)
  assert.ok(!JSON.stringify(first).includes('private'))
  for (const room of plan.rooms.filter(r => !r.storeId)) assert.ok(!JSON.stringify(first).includes(bindings[room.id]))
  for (const room of first.rooms.filter(r => !r.storeId)) assert.deepEqual(Object.keys(room).sort(), ['id', 'storeId', 'role', 'slot', 'x', 'z', 'angle', 'width', 'depth', 'wing'].sort())
  assert.deepEqual(project(stores.toReversed()), first)
  assert.deepEqual(createMallBuildingProjector()(stores.toReversed()), first)
  assert.deepEqual(project(stores.map(s => ({ ...s, product_count: 80 }))), first)
  assert.deepEqual(createMallBuildingProjector()(stores.map(s => ({ ...s, product_count: 80 }))), first)
  const removed = project(stores.filter(s => s.status === 'open'))
  assert.deepEqual(removed, first)
  const published = stores.map((s, i) => i === 6 ? { ...s, status: 'open' } : s)
  const next = project(published)
  assert.equal(next.rooms[6].storeId, bindings['room-6'])
  assert.deepEqual(createMallBuildingProjector()(published.toReversed()), next)
  assert.deepEqual(geometry(makeBuildingLayout(next, [])), geometry(makeBuildingLayout(first, [])))
  const extra = project([...published, { id: 'new-public-store', status: 'open', product_count: 1 }])
  assert.equal(extra.rooms.length, 15)
  assert.equal(extra.rooms.at(-1).slot, 14)
  assert.equal(extra.rooms.at(-1).storeId, 'new-public-store')
})

test('building and activity share source reads; outages preserve the building and an initial outage uses the reviewed plan', async () => {
  let now = Date.parse('2026-12-15T00:00:00Z'), reads = 0, fail = false
  const service = createMallLiveService({ now: () => now, readScene: async () => {
    reads++; if (fail) throw Error('private failure')
    return { server_time: new Date(now).toISOString(), stores: source(), visitors: [] }
  } })
  await Promise.all(Array.from({ length: 1000 }, (_, i) => i % 2 ? service.get() : service.getBuilding()))
  assert.equal(reads, 1)
  assert.deepEqual(await service.getBuilding(), plan)
  fail = true; now += 10000
  assert.equal((await service.get()).state, 'unavailable')
  assert.deepEqual(await service.getBuilding(), plan)
  const offline = createMallLiveService({ readScene: async () => { throw Error('offline') } })
  assert.deepEqual(await offline.getBuilding(), plan)
  const server = createServer((req, res) => { void serveMallBuilding(req, res, service) })
  server.listen(0, '127.0.0.1'); await once(server, 'listening')
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/mall/building`, response = await fetch(url)
    assert.deepEqual(await response.json(), plan)
    assert.equal((await fetch(url, { headers: { 'If-None-Match': response.headers.get('etag') } })).status, 304)
    assert.equal(await (await fetch(url, { method: 'HEAD' })).text(), '')
    assert.equal((await fetch(url, { method: 'POST' })).status, 405)
  } finally { server.close(); await once(server, 'close') }
})

test('invalid plans and private malformed sources cannot replace the building', () => {
  for (const value of [null, {}, { ...plan, version: 2 }, { version: 1, rooms: [] }, { version: 1, rooms: [plan.rooms[0], plan.rooms[0]] },
    { version: 1, rooms: [{ ...plan.rooms[0], depth: -1 }] }, { version: 1, rooms: [{ ...plan.rooms[0], role: 'arbitrary-role' }] }]) assert.equal(validBuilding(value), false)
  const project = createMallBuildingProjector()
  for (const stores of [[], null, [{ id: 'bad/id', status: 'open' }], [source()[0], source()[0]]]) assert.equal(project(stores), null)
})
