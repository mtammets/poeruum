// Every beat is in seconds. Flight, parcels, elves and camera edits share this
// clock, including the visible return flight before the next loading round.
export const santaDeliveryDuration = 52
export const santaTakeoffPhase = 3.2
export const santaLandingPhase = 49
export const santaStorySeconds = (seconds: number) => seconds
export const christmasStoryTime = (worldTime: number) => Math.max(0, worldTime - 2.6)

export const deliveryStops = [
  { arrival: 9.2, departure: 10.6, at: 2 / 12, kind: 'drop' },
  { arrival: 14.6, departure: 16, at: 4 / 12, kind: 'drop' },
  { arrival: 20.2, departure: 21.6, at: 6 / 12, kind: 'drop' },
  { arrival: 26.4, departure: 34.8, at: 8 / 12, kind: 'hand' },
] as const

export const personalDelivery = {
  index: 3,
  pickupStart: 26.8,
  exitStart: 27.05,
  exitEnd: 27.7,
  walkEnd: 29.5,
  giveStart: 30,
  giveEnd: 30.45,
  returnStart: 31,
  returnEnd: 32.8,
  boardEnd: 33.5,
} as const

export function parcelTiming(index: number) {
  const stop = deliveryStops[index]
  if (stop.kind === 'hand') return {
    release: personalDelivery.pickupStart, impact: personalDelivery.giveEnd,
    start: 28.7, outEnd: 29.8, liftEnd: personalDelivery.giveEnd,
    backStart: 30.95, backEnd: 31.95, finish: 32.2,
  }
  const release = stop.arrival + .18
  const impact = release + .72
  const start = impact + .3
  return { release, impact, start, outEnd: start + .78, liftEnd: start + 1.02,
    backStart: start + 1.2, backEnd: start + 2.15, finish: start + 2.4 }
}

export const loadingStart = (index: number) => .3 + index * .52
export const loadingEnd = (index: number) => loadingStart(index) + .38

export const christmasCloseups = [
  { id: 'elf-packing', start: 1, end: 2.6 },
  { id: 'parcel-arrival', start: 10.05, end: 12.35 },
  { id: 'doorstep-gift', start: 29.2, end: 31.85 },
] as const
