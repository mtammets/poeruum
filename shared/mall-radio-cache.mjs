import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MiB = 1024 ** 2
const allowedType = value => /^audio\/(mp4|mpeg|ogg)(?:;|$)/.test(value || '')
const abortError = () => new DOMException('Audio request cancelled', 'AbortError')

export function audioRange(range, ifRange, meta) {
  if (!range || ifRange && ifRange !== meta.etag && ifRange !== meta.modified) return { start: 0, end: meta.bytes - 1, status: 200 }
  const m = /^bytes=(\d*)-(\d*)$/.exec(range)
  if (!m || !m[1] && !m[2]) return null
  const start = m[1] ? Number(m[1]) : Math.max(0, meta.bytes - Number(m[2]))
  const end = m[1] && m[2] ? Math.min(Number(m[2]), meta.bytes - 1) : meta.bytes - 1
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && start <= end && start < meta.bytes
    ? { start, end, status: 206 } : null
}

/** Private disk cache. Authorization probes and immutable bytes have separate lifetimes. */
export function createMallRadioCache({ stream, directory = join(tmpdir(), `poeruum-radio-${randomUUID()}`),
  maxBytes = 256 * MiB, maxFileBytes = 64 * MiB, maxFills = 2, maxReaders = 1200, now = Date.now, event = () => {} }) {
  const probes = new Map(), entries = new Map()
  let filling = 0, reserved = 0, readers = 0, closed = false
  let folder
  const wake = entry => { for (const resolve of entry.waiters) resolve(); entry.waiters.clear() }
  async function probe(id) {
    let p = probes.get(id)
    if (p?.pending) return p.pending
    if (p && p.expires > now()) return p.value
    p = { expires: 0, pending: null, value: null }; probes.set(id, p)
    p.pending = (async () => {
      const response = await stream(id, { method: 'HEAD', headers: {}, signal: AbortSignal.timeout(8000) })
      await response.body?.cancel()
      if (response.status !== 200) return { status: [403, 404].includes(response.status) ? response.status : 503 }
      const version = response.headers.get('x-siirus-broadcast-version')
      // Next can omit Content-Length on HEAD; the authenticated source also
      // supplies the immutable full-file size in its broadcast metadata.
      const bytes = Number(response.headers.get('x-siirus-broadcast-bytes') ?? response.headers.get('content-length')), type = response.headers.get('content-type')
      if (!version || !/^[a-f0-9]{64}$/.test(version) || !allowedType(type)
        || !Number.isSafeInteger(bytes) || bytes <= 0 || bytes > maxFileBytes) return { status: 0 }
      return { status: 200, version, bytes, type, etag: `"${version}"`, modified: response.headers.get('last-modified') || '' }
    })().catch(() => ({ status: 503 }))
    try { p.value = await p.pending; p.expires = now() + 1000; return p.value }
    finally { p.pending = null; for (const [key, value] of probes) if (value !== p && !value.pending && value.expires < now()) probes.delete(key) }
  }
  async function remove(entry) {
    if (entries.get(entry.key) !== entry || entry.users || !entry.done) return
    entries.delete(entry.key); reserved -= entry.meta.bytes
    await rm(entry.path, { force: true }).catch(() => {})
  }
  async function fill(entry, id) {
    let handle, source
    try {
      await (folder ??= mkdir(directory, { recursive: true, mode: 0o700 }))
      handle = await open(entry.partial, 'wx', 0o600)
      source = await stream(id, { method: 'GET', headers: {}, signal: AbortSignal.any([entry.controller.signal, AbortSignal.timeout(60000)]) })
      if (source.status !== 200 || source.headers.get('x-siirus-broadcast-version') !== entry.meta.version
        || (source.headers.has('x-siirus-broadcast-bytes') || source.headers.has('content-length')) && Number(source.headers.get('x-siirus-broadcast-bytes') ?? source.headers.get('content-length')) !== entry.meta.bytes || !allowedType(source.headers.get('content-type')) || !source.body)
        throw Error('Audio version changed')
      const hash = createHash('sha256')
      for await (const chunk of source.body) {
        entry.controller.signal.throwIfAborted()
        if (entry.written + chunk.length > entry.meta.bytes) throw Error('Oversized audio')
        let offset = 0
        while (offset < chunk.length) { const result = await handle.write(chunk, offset, chunk.length - offset, entry.written + offset); offset += result.bytesWritten }
        hash.update(chunk); entry.written += chunk.length; wake(entry)
      }
      if (entry.written !== entry.meta.bytes || hash.digest('hex') !== entry.meta.version) throw Error('Incomplete audio')
      await handle.close(); handle = null
      await rename(entry.partial, entry.path)
      entry.complete = true
    } catch (error) {
      entry.error = error; if (!entry.controller.signal.aborted) event('source_errors'); probes.delete(id)
      await source?.body?.cancel().catch(() => {})
    } finally {
      await handle?.close().catch(() => {})
      entry.done = true; filling--; wake(entry)
      await rm(entry.partial, { force: true }).catch(() => {})
      if (entry.error) await remove(entry)
    }
  }
  const acquire = async (id, meta) => {
    const key = `${id}:${meta.version}`
    let entry = entries.get(key)
    if (entry && !entry.error && !entry.controller.signal.aborted) { entry.users++; entry.last = now(); event('cache_hits'); return entry }
    if (filling >= maxFills) return null
    for (const old of [...entries.values()].sort((a, b) => a.last - b.last)) {
      if (reserved + meta.bytes <= maxBytes) break
      await remove(old)
    }
    // Eviction awaits disk I/O: another request may have acquired this version meanwhile.
    entry = entries.get(key)
    if (entry && !entry.error && !entry.controller.signal.aborted) { entry.users++; entry.last = now(); event('cache_hits'); return entry }
    if (reserved + meta.bytes > maxBytes || entries.has(key) || filling >= maxFills) return null
    const filename = createHash('sha256').update(key).digest('hex')
    entry = { key, meta, users: 1, last: now(), written: 0, complete: false, done: false, error: null,
      path: join(directory, filename), partial: join(directory, `${filename}.part`), controller: new AbortController(), waiters: new Set() }
    entries.set(key, entry); reserved += meta.bytes; filling++; event('cache_misses')
    entry.task = fill(entry, id)
    return entry
  }
  return {
    get diagnostics() { return { entries: entries.size, reserved, filling, readers } },
    async audio(id, request) {
      if (closed || request.signal?.aborted) throw abortError()
      const meta = await probe(id)
      if (request.signal?.aborted) throw abortError()
      if (meta.status === 0) { event('cache_bypass'); return stream(id, request) }
      if (meta.status !== 200) return new Response(null, { status: meta.status })
      const range = audioRange(request.headers.range, request.headers['if-range'], meta)
      const headers = { 'content-type': meta.type, 'accept-ranges': 'bytes', etag: meta.etag,
        'cache-control': 'private, no-store', ...(meta.modified ? { 'last-modified': meta.modified } : {}) }
      if (!range) return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${meta.bytes}` } })
      headers['content-length'] = String(range.end - range.start + 1)
      if (range.status === 206) headers['content-range'] = `bytes ${range.start}-${range.end}/${meta.bytes}`
      if (request.method === 'HEAD') return new Response(null, { status: range.status, headers })
      if (readers >= maxReaders) return new Response(null, { status: 503, headers: { 'retry-after': '1' } })
      // Serialize reservation only; the actual transfer is shared and asynchronous.
      readers++
      let entry
      try { entry = await acquire(id, meta) } catch { readers--; return new Response(null, { status: 503 }) }
      if (!entry) { readers--; return new Response(null, { status: 503, headers: { 'retry-after': '1' } }) }
      let position = range.start, released = false, file
      const release = async () => {
        if (released) return
        released = true; readers--; entry.users--; wake(entry)
        request.signal?.removeEventListener('abort', abort)
        await file?.close().catch(() => {})
        if (!entry.users && !entry.done) entry.controller.abort()
        // A retry must not reuse the partial path while the failed fill is
        // still closing or removing it.
        if (entry.error) { await entry.task; await remove(entry) }
      }
      const abort = () => { void release() }
      request.signal?.addEventListener('abort', abort, { once: true })
      if (request.signal?.aborted) await release()
      const body = new ReadableStream({
        async pull(controller) {
          try {
            while (!released && !entry.error && !entry.done && (entry.written <= position || entry.written === entry.meta.bytes)) await new Promise(resolve => entry.waiters.add(resolve))
            if (released) throw abortError()
            if (entry.error) throw entry.error
            if (position > range.end) { await release(); controller.close(); return }
            if (entry.done && entry.written <= position) throw Error('Incomplete cache file')
            if (!file) {
              try { file = await open(entry.complete ? entry.path : entry.partial, 'r') }
              catch { file = await open(entry.path, 'r') }
            }
            const length = Math.min(64 * 1024, range.end - position + 1, entry.written - position)
            const chunk = Buffer.allocUnsafe(length)
            const { bytesRead } = await file.read(chunk, 0, length, position)
            if (!bytesRead) throw Error('Cache read failed')
            position += bytesRead; controller.enqueue(chunk.subarray(0, bytesRead))
            if (position > range.end) { await release(); controller.close() }
          } catch (error) { await release(); controller.error(error) }
        }, cancel: release,
      })
      return new Response(body, { status: range.status, headers })
    },
    async close() {
      closed = true
      for (const entry of entries.values()) entry.controller.abort()
      await Promise.allSettled([...entries.values()].map(e => e.task))
      await rm(directory, { recursive: true, force: true })
    },
  }
}
