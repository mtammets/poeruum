type SessionStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const key = 'poeruum:mall-active:v1'

// A renderer-process kill cannot send an error or run cleanup. A recent,
// unclosed session therefore needs an explicit start after the page reloads.
export function createMallRecovery(storage: () => SessionStore = () => window.sessionStorage, now = Date.now) {
  return {
    needsManualStart() {
      try {
        const value = storage().getItem(key)
        const started = value === null ? NaN : Number(value)
        const age = now() - started
        return Number.isFinite(started) && age >= 0 && age < 120_000
      } catch { return false }
    },
    mark() { try { storage().setItem(key, String(now())) } catch { /* Storage is optional. */ } },
    clear() { try { storage().removeItem(key) } catch { /* Storage is optional. */ } },
  }
}

export const mallRecovery = createMallRecovery()
