import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { serveStaticMedia } from '../shared/static-media.mjs'

const tracks = JSON.parse(await readFile(new URL('../src/data/mallMusic.json', import.meta.url), 'utf8'))
test('the repeating playlist contains the two complete, versioned local recordings', async () => {
  assert.equal(tracks.length, 2)
  assert.equal(new Set(tracks.map(track => track.id)).size, tracks.length)
  for (const track of tracks) {
    assert.match(track.src, /^\/audio\/kaubamaja\/[a-z0-9-]+-[a-f0-9]{16}\.m4a$/)
    const bytes = await readFile(new URL('../public' + track.src, import.meta.url))
    assert.equal(bytes.length, track.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), track.sha256)
    assert.ok(track.src.includes(track.sha256.slice(0, 16)))
    assert.equal(bytes.toString('ascii', 4, 8), 'ftyp')
  }
})

test('local music supports cache revalidation, HEAD, seeking and invalid ranges', async () => {
  const file = new URL('../public' + tracks[0].src, import.meta.url), info = await stat(file)
  const server = createServer((req, res) => void serveStaticMedia(req, res, file, info, 'audio/mp4'))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${server.address().port}/music.m4a`
  try {
    const head = await fetch(url, { method: 'HEAD' })
    assert.equal(head.status, 200); assert.equal(head.headers.get('content-type'), 'audio/mp4')
    assert.equal(Number(head.headers.get('content-length')), tracks[0].bytes)
    assert.match(head.headers.get('cache-control'), /immutable/)
    assert.equal((await head.arrayBuffer()).byteLength, 0)
    const partial = await fetch(url, { headers: { Range: 'bytes=100-199' } })
    assert.equal(partial.status, 206)
    assert.equal(partial.headers.get('content-range'), `bytes 100-199/${tracks[0].bytes}`)
    const original = await readFile(file)
    assert.deepEqual(Buffer.from(await partial.arrayBuffer()), original.subarray(100, 200))
    const suffix = await fetch(url, { headers: { Range: 'bytes=-20' } })
    assert.equal(suffix.status, 206)
    assert.deepEqual(Buffer.from(await suffix.arrayBuffer()), original.subarray(-20))
    assert.equal((await fetch(url, { headers: { 'If-None-Match': head.headers.get('etag') } })).status, 304)
    assert.equal((await fetch(url, { headers: { Range: 'bytes=999999999-' } })).status, 416)
    assert.equal((await fetch(url, { method: 'POST' })).status, 405)
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
})
