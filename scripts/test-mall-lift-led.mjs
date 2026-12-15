import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import { liftLedLayout } from '../public/kaubamaja3d/atrium/mall-lift-led-layout.js'
import { makeLiftLayout, LIFT_FLOORS } from '../public/kaubamaja3d/atrium/mall-lift-layout.js'
import { DEFAULT_LIFT_LED, parseLiftLedSettings } from '../public/kaubamaja3d/atrium/lift-led-settings.js'
import { createLiftLedService, serveLiftLed } from '../shared/mall-lift-led-server.mjs'

test('transparent wrap leaves both entrances and structural bands clear, with outward readable faces', () => {
  const lift = makeLiftLayout({ info: {}, corner: {} }), plan = liftLedLayout(lift)
  assert.equal(plan.panels.length, 11)
  assert.ok(plan.panels.length * 2 <= 24)
  assert.equal(liftLedLayout(null).panels.length, 0)
  for (const panel of plan.panels) {
    const [a, b, c] = panel.corners, y0 = a[1], y1 = c[1]
    assert.ok(y0 >= .12 && y1 < plan.height - .06)
    assert.ok(y1 <= LIFT_FLOORS[1] - .18 || y0 >= LIFT_FLOORS[1] - .06)
    if (panel.face === 'front') for (const floor of LIFT_FLOORS) {
      assert.ok(y0 >= floor + lift.height || y1 <= floor || b[0] <= lift.x - .9 || a[0] >= lift.x + .9, 'LED intersects a door')
    }
    const tangent = [b[0]-a[0], b[2]-a[2]], outward = [tangent[1], -tangent[0]]
    const center = [(a[0]+b[0])/2-lift.x, (a[2]+b[2])/2-lift.z]
    assert.ok(outward[0]*center[0]+outward[1]*center[1] > 0)
    assert.ok(panel.faceUv[1][0] < panel.faceUv[0][0], 'Brand should read left to right from outside')
    assert.ok(panel.uv.flat().every(v => v >= 0 && v <= 1))
  }
})

test('public configuration validates URLs, lengths and colors and drops private fields', () => {
  assert.deepEqual(parseLiftLedSettings({ ...DEFAULT_LIFT_LED, updated_by: 'private' }), DEFAULT_LIFT_LED)
  for (const patch of [{ mode:'other' }, { revision:-1 }, { accent:'red' }, { primary:123 }, { message:'\n' }, { brandName:' ' }, { logoUrl:'javascript:alert(1)' }, { logoUrl:'https://user:password@example.com/logo.png' }, { website:'x'.repeat(61) }]) {
    assert.throws(() => parseLiftLedSettings({ ...DEFAULT_LIFT_LED, ...patch }))
  }
})

test('many viewers share one settings fetch, outages retain the last selected mode', async () => {
  let time = 0, reads = 0, fail = false
  const service = createLiftLedService({ now:() => time, read:async () => { reads++; if(fail) throw Error('private backend error'); return { ...DEFAULT_LIFT_LED, mode:'off', revision:1, private:'hidden' } } })
  const results = await Promise.all(Array.from({ length:100 }, () => service.get()))
  assert.equal(reads,1); assert.ok(results.every(v => v.mode === 'off' && !('private' in v)))
  time = 29999; await service.get(); assert.equal(reads,1)
  fail = true; time = 30001; assert.equal((await service.get()).mode,'off'); assert.equal(reads,2)
  await service.get(); assert.equal(reads,2)
})

test('public endpoint is cacheable and readable by Pi, and cannot change settings', async () => {
  const service = createLiftLedService({ read:async () => DEFAULT_LIFT_LED })
  const server = createServer((req,res) => { void serveLiftLed(req,res,service) })
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/mall/lift-led`
    const r = await fetch(url)
    assert.equal(r.headers.get('access-control-allow-origin'),'*'); assert.match(r.headers.get('cache-control'),/s-maxage=30/)
    assert.deepEqual(await r.json(),DEFAULT_LIFT_LED)
    assert.equal((await fetch(url,{ method:'POST', body:'{"mode":"off"}' })).status,405)
    assert.equal(await (await fetch(url,{ method:'HEAD' })).text(),'')
  } finally { await new Promise(resolve => server.close(resolve)) }
})
