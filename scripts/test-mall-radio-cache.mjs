import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createMallRadioCache } from '../shared/mall-radio-cache.mjs'
import { createMallRadioUsage } from '../shared/mall-radio-usage.mjs'

const digest = data => createHash('sha256').update(data).digest('hex')
const request = (method = 'GET', headers = {}, signal = new AbortController().signal) => ({ method, headers, signal })
function fixture(options = {}) {
  let bytes = Buffer.alloc(256 * 1024, 17), allowed = true, time = Date.now(), gets = 0, heads = 0, cancelled = 0
  const cache = createMallRadioCache({ now: () => time, ...options, stream: async (id, req) => {
    if (!allowed) return new Response(null, { status: 403 })
    const data = bytes, headers = { 'content-type': 'audio/mp4', 'content-length': String(data.length), 'x-siirus-broadcast-version': digest(data) }
    if (req.method === 'HEAD') { heads++; return new Response(null, { headers }) }
    gets++; let offset = 0
    const body = new ReadableStream({ async pull(c) {
      await new Promise(resolve => setTimeout(resolve, 2))
      if (req.signal.aborted) { cancelled++; c.error(Error('Aborted')); return }
      c.enqueue(data.subarray(offset, offset + 8192)); offset += 8192
      if (offset >= data.length) c.close()
    }, cancel() { cancelled++ } })
    return new Response(body, { headers })
  } })
  return { cache, get bytes() { return bytes }, get stats() { return { gets, heads, cancelled } },
    revoke() { allowed = false; time += 1100 }, change() { bytes = Buffer.alloc(bytes.length, 23); time += 1100 } }
}
test('100 simultaneous readers share one cold download; warm bytes retain fresh authorization', async () => {
  const f = fixture()
  try {
    const outputs = await Promise.all(Array.from({ length: 100 }, async () => Buffer.from(await (await f.cache.audio('one', request())).arrayBuffer())))
    assert.ok(outputs.every(b => b.equals(f.bytes))); assert.equal(f.stats.gets, 1); assert.equal(f.stats.heads, 1)
    assert.deepEqual(Buffer.from(await (await f.cache.audio('one', request())).arrayBuffer()), f.bytes)
    assert.equal(f.stats.gets, 1)
    f.revoke(); assert.equal((await f.cache.audio('one', request())).status, 403)
  } finally { await f.cache.close() }
})
test('HEAD and invalid ranges never download; suffix ranges, If-Range and changed versions are correct', async () => {
  const f = fixture()
  try {
    const head = await f.cache.audio('one', request('HEAD')); assert.equal(head.status, 200); assert.equal((await head.arrayBuffer()).byteLength, 0)
    assert.equal((await f.cache.audio('one', request('GET', { range: 'bytes=8-2' }))).status, 416); assert.equal(f.stats.gets, 0)
    const part = await f.cache.audio('one', request('GET', { range: 'bytes=-12' })); assert.equal(part.status, 206)
    assert.equal((await part.arrayBuffer()).byteLength, 12)
    const changedRange = await f.cache.audio('one', request('GET', { range: 'bytes=0-1', 'if-range': '"old"' }))
    assert.equal(changedRange.status, 200); await changedRange.arrayBuffer()
    f.change(); const changed = await f.cache.audio('one', request()); assert.notEqual(changed.headers.get('etag'), head.headers.get('etag'))
    assert.deepEqual(Buffer.from(await changed.arrayBuffer()), f.bytes); assert.equal(f.stats.gets, 2)
  } finally { await f.cache.close() }
})
test('one leaving listener cannot abort another; all listeners leaving cancel the fill', async () => {
  const f = fixture()
  try {
    const a = await f.cache.audio('one', request()), b = await f.cache.audio('one', request())
    await a.body.cancel(); assert.deepEqual(Buffer.from(await b.arrayBuffer()), f.bytes)
    f.change(); const c = await f.cache.audio('one', request()); await c.body.cancel()
    await new Promise(resolve => setTimeout(resolve, 80)); assert.equal(f.cache.diagnostics.filling, 0)
    assert.equal(f.cache.diagnostics.readers, 0)
  } finally { await f.cache.close() }
})
test('usage retries cumulative buckets without duplicating them and tracks actual partial bytes', async () => {
  const saved = new Map(); let fail = true, time = Date.now()
  const u = createMallRadioUsage({ now: () => time, interval: 60000, save: async rows => {
    if (fail) { fail = false; throw Error('Offline') }
    for (const row of rows) saved.set(row.minute, row)
  } })
  u.add('listener_bytes', 20); await u.flush(); u.add('listener_bytes', 30); await u.flush()
  assert.equal([...saved.values()][0].counters.listener_bytes, 50)
  await u.flush(); assert.equal(saved.size, 1)
  time += 61000; u.add('listener_bytes', 7); await u.flush(); assert.equal(saved.size, 2)
  await u.close()
})

test('bounded fills and disk LRU do not evict a file while it is being read', async () => {
  const f = fixture({ maxFills: 1, maxBytes: 300 * 1024 })
  try {
    const first = await f.cache.audio('one', request())
    assert.equal((await f.cache.audio('two', request())).status, 503)
    assert.deepEqual(Buffer.from(await first.arrayBuffer()), f.bytes)
    assert.deepEqual(Buffer.from(await (await f.cache.audio('two', request())).arrayBuffer()), f.bytes)
    assert.equal(f.stats.gets, 2); assert.equal(f.cache.diagnostics.entries, 1)
    assert.equal(f.cache.diagnostics.reserved, f.bytes.length)
  } finally { await f.cache.close() }
})
test('a corrupt fill is rejected and cannot become a warm cache hit', async () => {
  const data = Buffer.alloc(1000, 7); let downloads = 0
  const cache = createMallRadioCache({ stream: async (_id, req) => {
    if (req.method !== 'HEAD') downloads++
    return new Response(req.method === 'HEAD' ? null : data, { headers: { 'content-type': 'audio/mp4', 'content-length': String(data.length), 'x-siirus-broadcast-version': 'f'.repeat(64) } })
  } })
  try {
    for (let n = 0; n < 2; n++) await assert.rejects(async () => (await cache.audio('bad', request())).arrayBuffer())
    assert.equal(downloads, 2); assert.equal(cache.diagnostics.entries, 0)
  } finally { await cache.close() }
})

test('explicit HEAD metadata works when the HTTP framework omits Content-Length', async () => {
  const data = Buffer.alloc(1000, 9); let downloads = 0
  const cache = createMallRadioCache({ stream: async (_id, req) => {
    const headers = { 'content-type': 'audio/mp4', 'x-siirus-broadcast-version': digest(data) }
    if (req.method === 'HEAD') { assert.equal(req.headers.range, undefined); return new Response(null, { headers: { ...headers, 'x-siirus-broadcast-bytes': String(data.length) } }) }
    downloads++; return new Response(data, { headers })
  } })
  try {
    for (let n = 0; n < 2; n++) assert.deepEqual(Buffer.from(await (await cache.audio('valid', request())).arrayBuffer()), data)
    assert.equal(downloads, 1)
  } finally { await cache.close() }
})
