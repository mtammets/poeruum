import assert from 'node:assert/strict'
import { joinedRectangles } from '../public/kaubamaja3d/atrium/mall-upper-layout.js'

const rounded = n => Math.round(n * 1e6) / 1e6
function edges(rectangles) {
  const lines = rectangles.map(r => r.z0 === r.z1
    ? { axis: 'x', line: rounded(r.z0), start: rounded(r.x0), end: rounded(r.x1) }
    : { axis: 'z', line: rounded(r.x0), start: rounded(r.z0), end: rounded(r.z1) })
    .sort((a, b) => a.axis.localeCompare(b.axis) || a.line - b.line || a.start - b.start)
  const result = []
  for (const e of lines) {
    const last = result.at(-1)
    if (last && last.axis === e.axis && last.line === e.line && e.start <= last.end) last.end = Math.max(last.end, e.end)
    else result.push(e)
  }
  return result
}

// Retain the audited rooms and circulation. The lift bridge and the cafe's
// 0.24 m² exterior corner closure are the two local slab additions.
export function assertMallGeometry(actual, baseline) {
  for (const key of ['rooms', 'wings', 'floors', 'walls']) assert.deepEqual(actual[key], baseline[key], key)
  assert.deepEqual(joinedRectangles(baseline.upperDecks, actual.upperDecks), [], 'No existing upper floor removed')
  const added = joinedRectangles(actual.upperDecks, baseline.upperDecks)
  assert.deepEqual(added, [
    { x0: -18.2, x1: -17.8, z0: -20, z1: -19.4 },
    { x0: 9.9, x1: 12.5, z0: -10.4, z1: -8.2 },
  ], 'Only the lift bridge and the aligned cafe window corner add floor')
  const expected = baseline.upperRailings.flatMap(r => {
    if (r.z0 !== -10.4 || r.z1 !== -10.4 || r.x1 <= 9.9 || r.x0 >= 12.5) return [r]
    return [{ ...r, x1: Math.min(r.x1, 9.9) }, { ...r, x0: Math.max(r.x0, 12.5) }].filter(e => e.x1 > e.x0)
  })
  expected.push(
    { x0: 9.9, x1: 9.9, z0: -10.4, z1: -8.2 }, { x0: 12.5, x1: 12.5, z0: -10.4, z1: -8.2 },
    { x0: 9.9, x1: 10.35, z0: -8.2, z1: -8.2 }, { x0: 12.05, x1: 12.5, z0: -8.2, z1: -8.2 },
  )
  assert.deepEqual(edges(actual.upperRailings), edges(expected), 'Existing rails remain; only the lift bridge changes their boundary')
}
