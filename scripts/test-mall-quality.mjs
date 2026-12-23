import assert from 'node:assert/strict'
import { test } from 'node:test'
import { backgroundSize, createQualityPolicy, drawingSize } from '../public/kaubamaja3d/atrium/mall-quality.js'
import { FrameTargets } from '../public/kaubamaja3d/atrium/mall-frame-cache.js'

const MiB = 1024 * 1024
test('web profiles fit Retina displays while keeping touch and low-memory budgets smaller', () => {
  const desktop = createQualityPolicy().current
  const phone = createQualityPolicy({ touch: true, shortEdge: 390 }).current
  const tablet = createQualityPolicy({ touch: true, shortEdge: 834 }).current
  const small = createQualityPolicy({ touch: true, shortEdge: 390, memory: 2 }).current
  assert.equal(desktop.pixels, 3000000)
  assert.equal(phone.pixels, 800000)
  assert.equal(tablet.pixels, 1300000)
  assert.deepEqual([desktop.cacheBytes, tablet.cacheBytes, phone.cacheBytes], [192, 48, 32].map(n => n * MiB))
  assert.ok(small.pixels < phone.pixels)
  assert.equal(small.cacheBytes, 24 * MiB)
  assert.equal(small.antialias, false)
  for (const memory of [0, 2, 4, 8]) {
    const mobile = createQualityPolicy({ touch: true, shortEdge: 390, memory }).current
    assert.equal(mobile.antialias, false, 'Unknown memory must not enable multisampling on Safari')
    assert.equal(mobile.artworkScale, .25)
    assert.equal(mobile.proxyLimit, 2)
    assert.equal(mobile.floorSize, 512)
    assert.equal(mobile.shadowSize, 1024)
    const size = drawingSize(844, 390, 3, mobile.pixels)
    const background = backgroundSize(size, { motion: { zoom: 1.48 } }, mobile.pixels, mobile.cacheBytes)
    assert.ok(background.width * background.height * 8 * 6 <= mobile.cacheBytes, 'Both camera pairs and a retained view must fit together')
  }
})

test('canvas and cropped backgrounds respect pixel, hardware dimension and cache limits', () => {
  assert.equal(drawingSize(0, 100, 2, 3000000), null)
  assert.deepEqual(drawingSize(1280, 538, 2, 3000000), { width: 2560, height: 1076, ratio: 2 })
  for (const [w, h] of [[1280, 800], [390, 844], [834, 1194], [10000, 50]]) {
    const size = drawingSize(w, h, 3, 3000000, 4096)
    assert.ok(size.width * size.height <= 3000000)
    assert.ok(size.width <= 4096 && size.height <= 4096)
    const background = backgroundSize(size, { motion: { zoom: 1.48 } }, 3000000, 64 * MiB, 4096)
    assert.ok(background.width * background.height <= 4050000)
    assert.ok(background.width * background.height * 24 <= 64 * MiB)
    assert.ok(background.width <= 4096 && background.height <= 4096)
  }
})

const clockedPolicy = options => {
  let time = 0
  const saved = [], quality = createQualityPolicy({ ...options, now: () => time, save: x => saved.push(x) })
  return { quality, saved, advance(ms) { time += ms }, frames(count, elapsed) {
    for (let i = 0; i < count; i++) { time += elapsed; quality.observe(elapsed) }
  } }
}
test('a single hitch and a hidden-tab pause do not lower quality; sustained overload does', () => {
  const c = clockedPolicy()
  c.advance(6000); c.frames(1, 150); c.frames(400, 1000 / 30)
  assert.equal(c.quality.current.level, 4)
  c.frames(1, 60000); c.frames(120, 50)
  assert.equal(c.quality.current.level, 4)
  c.frames(220, 50)
  assert.equal(c.quality.current.level, 3)
  c.frames(900, 1000 / 30)
  assert.equal(c.quality.current.level, 3, 'Recovery must not oscillate after a few good seconds')
  c.frames(1200, 1000 / 30)
  assert.equal(c.quality.current.level, 4)
})
test('context failure reduces the ceiling and persists a conservative recovery without AA', () => {
  const c = clockedPolicy()
  c.quality.failure()
  assert.equal(c.quality.current.level, 3)
  const next = createQualityPolicy({ recovery: c.saved[0] })
  assert.equal(next.current.level, 3)
  assert.equal(next.current.antialias, false)
  c.advance(10000); c.frames(5000, 1000 / 30)
  assert.equal(c.quality.current.level, 3)
})

test('very slow devices lower resolution without waiting half a minute for enough frames', () => {
  const c = clockedPolicy()
  c.frames(75, 200)
  assert.equal(c.quality.current.level, 3, 'Sustained 5 fps must adapt within 15 seconds, including startup warmup')
  c.quality.reset()
  c.frames(20, 200)
  assert.equal(c.quality.current.level, 3, 'A resumed view still receives its warmup window')
})

function targets(budget = 2400) {
  let serial = 0
  const destroyed = [], cache = new Map()
  const pool = new FrameTargets({ budget, create: (width, height) => ({ id: ++serial, width, height }), destroy: t => destroyed.push(t) })
  const put = (id, used = 0, pinned) => {
    const target = pool.take(10, 10, cache, pinned)
    if (target) cache.set(id, { target, used })
    return target
  }
  return { pool, cache, put, destroyed }
}
test('cache churn never evicts the displayed frame or exceeds the byte budget', () => {
  const t = targets(), displayed = t.put('displayed')
  for (let i = 0; i < 100; i++) {
    assert.ok(t.put(`shot:${i}`, i, new Set([displayed])))
    assert.ok(t.pool.bytes <= t.pool.budget)
    assert.ok(t.cache.has('displayed'))
  }
  assert.equal(t.cache.size, 3)
  assert.equal(t.pool.peak, 2400)
  assert.equal(t.pool.evictions, 98)
  assert.equal(t.destroyed.includes(displayed), false)
})
test('a reserved arrival and both moving camera pairs fit the existing phone budget during repeated cuts', () => {
  for (const aspect of [.46, .76, 2.38]) {
    const policy = createQualityPolicy({ touch: true, shortEdge: 390 }).current
    const pool = new FrameTargets({ budget: policy.cacheBytes, create: (width, height) => ({ width, height }), destroy() {} })
    const cache = new Map(), frame = drawingSize(390, 390 / aspect, 3, policy.pixels)
    const size = backgroundSize(frame, { motion: { zoom: 1.035 } }, policy.pixels, policy.cacheBytes)
    const put = (id, pinned) => {
      const target = pool.take(size.width, size.height, cache, pinned)
      assert.ok(target, id); cache.set(id, { target, used: cache.size }); return target
    }
    const arrival = put('entry:story:wide', new Set())
    let current = [put('current:0', new Set([arrival])), put('current:1', new Set([arrival]))]
    for (let cut = 0; cut < 30; cut++) {
      const pinned = new Set([arrival, ...current])
      const first = put(`cut:${cut}:0`, pinned); pinned.add(first)
      const second = put(`cut:${cut}:1`, pinned)
      current = [first, second]
      assert.ok(cache.has('entry:story:wide'))
      assert.ok(pool.bytes <= policy.cacheBytes)
    }
  }
})
test('resize retains one complete old view and counts it against replacement allocations', () => {
  const t = targets(), held = t.put('held')
  t.put('old:1'); t.put('old:2'); t.cache.clear(); t.pool.clear(held)
  assert.equal(t.pool.bytes, 800)
  assert.ok(t.put('replacement'))
  assert.ok(t.put('prefetch'))
  assert.equal(t.pool.take(20, 20, t.cache), null)
  assert.equal(t.destroyed.includes(held), false)
  t.pool.release(held)
  t.pool.clear()
  assert.equal(t.pool.bytes, 0)
  assert.equal(new Set(t.destroyed).size, t.destroyed.length, 'Dispose each target once')
})
test('cancelled targets are reused and mismatched spares are disposed', () => {
  const t = targets()
  const pending = t.pool.take(10, 10, t.cache)
  t.pool.recycle(pending)
  assert.equal(t.pool.take(10, 10, t.cache), pending)
  t.pool.recycle(pending)
  assert.ok(t.pool.take(12, 12, t.cache))
  assert.ok(t.destroyed.includes(pending))
  t.pool.clear()
  assert.equal(t.pool.bytes, 0)
})
test('all pinned frames cause a recoverable allocation refusal instead of unbounded growth', () => {
  const t = targets(), pinned = new Set([t.put('a'), t.put('b'), t.put('c')])
  assert.equal(t.pool.take(10, 10, t.cache, pinned), null)
  assert.equal(t.pool.bytes, 2400)
  assert.equal(t.destroyed.length, 0)
})

test('small windows still have a bounded number of prepared camera views', () => {
  const t = targets(100000)
  for (let i = 0; i < 50; i++) t.put(`shot:${i}`, i)
  assert.equal(t.cache.size, 16)
  assert.equal(t.pool.owned.size, 16)
  assert.ok(t.pool.bytes <= t.pool.budget)
})
