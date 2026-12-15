import { randomUUID } from 'node:crypto'
import { Transform } from 'node:stream'

export const usageFields = ['source_bytes', 'listener_bytes', 'state_bytes', 'source_probes', 'source_downloads', 'source_errors',
  'cache_hits', 'cache_misses', 'cache_bypass', 'requests', 'aborted', 'errors']

export function createMallRadioUsage({ save, now = Date.now, bootId = randomUUID(), interval = 15000, maxBuckets = 120 } = {}) {
  const buckets = new Map(); let timer, pending, revision = 0, enabled = true
  const empty = () => Object.fromEntries(usageFields.map(k => [k, 0]))
  function add(name, value = 1) {
    if (!usageFields.includes(name) || !Number.isSafeInteger(value) || value <= 0) return
    const minute = new Date(Math.floor(now() / 60000) * 60000).toISOString()
    let b = buckets.get(minute)
    if (!b) { b = { boot_id: bootId, minute, counters: empty(), revision: 0, saved: 0 }; buckets.set(minute, b) }
    b.counters[name] += value; b.revision = ++revision
    // Keep unsaved data bounded. A counter records the lost telemetry buckets.
    while (buckets.size > maxBuckets) { buckets.delete(buckets.keys().next().value); b.counters.errors++ }
    if (save && !timer) { timer = setTimeout(() => { timer = null; void flush() }, interval); timer.unref?.() }
  }
  async function flush() {
    if (!save || pending) return pending
    const rows = [...buckets.values()].filter(b => b.revision !== b.saved).map(b => ({ boot_id: b.boot_id, minute: b.minute, counters: { ...b.counters }, revision: b.revision }))
    if (!rows.length) return
    pending = (async () => {
      try {
        const settings = await save(rows)
        if (typeof settings?.radio_enabled === 'boolean') enabled = settings.radio_enabled
        for (const row of rows) { const b = buckets.get(row.minute); if (b) { b.saved = row.revision; if (b.revision === row.revision && Date.parse(row.minute) < Math.floor(now() / 60000) * 60000) buckets.delete(row.minute) } }
      } catch { /* Retry the same cumulative counters, never add them twice. */ }
      finally {
        pending = null
        if ([...buckets.values()].some(b => b.revision !== b.saved) && !timer) { timer = setTimeout(() => { timer = null; void flush() }, interval); timer.unref?.() }
      }
    })()
    return pending
  }
  return { add, flush, get enabled() { return enabled },
    counter(name) { return new Transform({ transform(chunk, encoding, done) { add(name, chunk.length); done(null, chunk) } }) },
    get diagnostics() { return { pendingBuckets: [...buckets.values()].filter(b => b.saved !== b.revision).length } },
    async close() { clearTimeout(timer); timer = null; await flush(); clearTimeout(timer); timer = null },
  }
}

export function configuredMallRadioUsage(env) {
  const base = (env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const key = env.MALL_RADIO_USAGE_KEY || ''
  const publicKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
  return createMallRadioUsage({ save: base && key && publicKey ? async rows => {
    const response = await fetch(`${base}/rest/v1/rpc/record_mall_radio_usage`, { method: 'POST',
      headers: { apikey: publicKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ingest_key: key, samples: rows }), signal: AbortSignal.timeout(8000) })
    if (!response.ok) throw Error('Usage storage unavailable')
    return response.json()
  } : undefined })
}
