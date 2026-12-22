import { expect, it } from 'vitest'
import { createMallRecovery } from './directoryMallRecovery'

it('requires a manual start after an abrupt reload, but permits a clean exit and expires old sessions', () => {
  const values = new Map<string, string>()
  const storage = () => ({ getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) }, removeItem: (key: string) => { values.delete(key) } })
  let time = 10_000
  const recovery = createMallRecovery(storage, () => time)
  expect(recovery.needsManualStart()).toBe(false)
  recovery.mark()
  expect(createMallRecovery(storage, () => time + 500).needsManualStart()).toBe(true)
  time += 110_000
  recovery.mark()
  time += 30_000
  expect(recovery.needsManualStart()).toBe(true)
  recovery.clear()
  expect(recovery.needsManualStart()).toBe(false)
  recovery.mark()
  time += 120_000
  expect(recovery.needsManualStart()).toBe(false)
})

it('works when session storage is disabled and rejects invalid timestamps', () => {
  const unavailable = createMallRecovery(() => { throw Error('Storage disabled') })
  expect(unavailable.needsManualStart()).toBe(false)
  expect(() => { unavailable.mark(); unavailable.clear() }).not.toThrow()
  for (const value of ['invalid', 'Infinity', '200001']) {
    const recovery = createMallRecovery(() => ({ getItem: () => value, setItem() {}, removeItem() {} }), () => 200_000)
    expect(recovery.needsManualStart()).toBe(false)
  }
})
