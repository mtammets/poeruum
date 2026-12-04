import { christmasCloseups, santaDeliveryDuration, santaLandingPhase, santaTakeoffPhase } from './christmasStory'
import { christmasWorkshopLocation } from './christmasLayout'
import type { santaDeliveryPose } from './santaDelivery'

const smooth = (time: number, from: number, to: number) => {
  const t = Math.max(0, Math.min(1, (time - from) / (to - from)))
  return t * t * t * (t * (t * 6 - 15) + 10)
}

// Bake a softly led travelling camera once. The periodic filter keeps the
// journey continuous through landing and the next takeoff, independent of FPS.
// Only the explicitly authored inserts below cut; the world never resets.
export function createChristmasCamera(poseAt: (time: number) => ReturnType<typeof santaDeliveryPose>) {
  const rate = 60, count = santaDeliveryDuration * rate
  const raw = Array.from({ length: count }, (_, i) => {
    const time = i / rate, pose = poseAt(time + .22)
    const atWorkshop = 1 - smooth(time, santaTakeoffPhase - .4, santaTakeoffPhase + 2)
      + smooth(time, santaLandingPhase - 2.5, santaLandingPhase)
    const x = pose.position.x + Math.cos(pose.heading) * .65
    const z = pose.position.z - Math.sin(pose.heading) * .65 - .55
    return [x + (christmasWorkshopLocation.x - x) * atWorkshop,
      2.05 + pose.position.y * .28,
      z + (1.35 - z) * atWorkshop]
  })
  const radius = 54
  const weights = Array.from({ length: radius * 2 + 1 }, (_, i) => Math.exp(-.5 * ((i - radius) / 26) ** 2))
  const sum = weights.reduce((a, b) => a + b, 0)
  const track = raw.map((_, i) => {
    const sample = [0, 0, 0]
    weights.forEach((weight, j) => {
      const point = raw[(i + j - radius + count) % count]
      for (let axis = 0; axis < 3; axis++) sample[axis] += point[axis] * weight / sum
    })
    return sample
  })
  function coordinate(time: number, axis: number) {
    const position = time * rate, index = Math.floor(position), t = position - index
    const at = (offset: number) => track[(index + offset + count) % count][axis]
    const a = at(-1), b = at(0), c = at(1), d = at(2)
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  }
  return (time: number, aspect: number) => {
    const phase = ((time % santaDeliveryDuration) + santaDeliveryDuration) % santaDeliveryDuration
    const insert = christmasCloseups.find(shot => phase >= shot.start && phase < shot.end)
    if (insert) {
      const p = (phase - insert.start) / (insert.end - insert.start)
      const closeup = insert.id === 'elf-packing'
        ? { x: -14.55, y: .9, z: 1.65, offsetX: 6, offsetY: 6, offsetZ: 18, height: 3.8 }
        : insert.id === 'parcel-arrival'
          ? { x: -5.85, y: .75, z: .3, offsetX: -4.5, offsetY: 2.5, offsetZ: 1, height: 3.2 }
          : { x: 6.05, y: .75, z: -.85, offsetX: 1.8, offsetY: 2.5, offsetZ: -4.8, height: 3.2 }
      const portraitWidth = insert.id === 'elf-packing' ? 3.8 : 3
      const viewHeight = aspect < 1.1 ? Math.max(4.3, portraitWidth / aspect) : closeup.height - p * .1
      // Keep the near plane above the snow even in a tall phone fullscreen.
      const distance = insert.id === 'elf-packing' ? 1 : Math.max(1, viewHeight / 5.6)
      return { id: insert.id, ...closeup, x: closeup.x + p * .06,
        offsetX: closeup.offsetX * distance, offsetY: closeup.offsetY * distance,
        offsetZ: closeup.offsetZ * distance, viewHeight }
    }
    const x = coordinate(phase, 0), y = coordinate(phase, 1), z = coordinate(phase, 2)
    const workshop = smooth(-x, 9, 16)
    const yaw = -.08 + smooth(x, -8, 7) * .23
    return { id: 'journey', x, y, z,
      offsetX: Math.sin(yaw) * 18, offsetY: 6, offsetZ: Math.cos(yaw) * 18,
      viewHeight: aspect < 1.1 ? Math.max(9.2, (6.2 + workshop * 1.6) / aspect) : 8.1 }
  }
}
