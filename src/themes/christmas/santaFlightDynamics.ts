import * as T from 'three'

type FlightGuide = { position: T.Vector3; heading: number; pitch: number; flying: boolean }
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

// Bake a lightweight suspension model once. Rendering, seeking, pausing and the
// glitter trail all read exactly the same motion, independent of frame rate.
export function createSleighDynamics(guideAt: (time: number) => FlightGuide, duration: number) {
  const rate = 60, count = Math.round(duration * rate), dt = 1 / rate
  const guides = Array.from({ length: count }, (_, i) => guideAt(i * dt))
  const at = (index: number) => guides[(index + count) % count]
  const speeds = guides.map((_, i) => at(i + 1).position.distanceTo(at(i - 1).position) / (2 * dt))
  const keys = ['heading', 'bank', 'pitch', 'side', 'heave', 'steering', 'drive', 'stride'] as const
  type Channel = typeof keys[number]
  const samples = Object.fromEntries(keys.map(key => [key, new Float32Array(count)])) as Record<Channel, Float32Array>
  const state = { heading: guides[0].heading, bank: 0, pitch: 0, side: 0, heave: 0, steering: 0 }
  const velocity = { heading: 0, bank: 0, pitch: 0, side: 0, heave: 0, steering: 0 }
  function spring(key: keyof typeof state, target: number, frequency: number, damping: number, angular = false) {
    const error = angular ? angleDifference(target, state[key]) : target - state[key]
    velocity[key] += (frequency * frequency * error - 2 * damping * frequency * velocity[key]) * dt
    if (key === 'heading') velocity[key] = T.MathUtils.clamp(velocity[key], -1.8, 1.8)
    state[key] += velocity[key] * dt
  }
  let stride = 0
  // Two warm-up laps make the spring state periodic at the loop seam.
  for (let frame = 0; frame < count * 3; frame++) {
    const i = frame % count, guide = guides[i], speed = speeds[i]
    const yawRate = angleDifference(at(i + 1).heading, at(i - 1).heading) / (2 * dt)
    const acceleration = (speeds[(i + 1) % count] - speeds[(i - 1 + count) % count]) / (2 * dt)
    const air = guide.flying ? 1 : 0
    const force = T.MathUtils.clamp(yawRate * speed, -1.5, 1.5) * air
    const slip = T.MathUtils.clamp(force * .6, -.48, .48)
    // Lead the turn, let the tail slide out, then let the springs countersteer
    // and settle. Braking lifts the nose before the delivery hover.
    spring('heading', guide.heading + T.MathUtils.clamp(yawRate * .5, -.4, .4) * air + slip, 3.2, .7, true)
    spring('bank', -T.MathUtils.clamp(Math.atan(force * 1.4), -.62, .62), 3.8, .62)
    spring('pitch', T.MathUtils.clamp(guide.pitch + Math.max(0, -acceleration) * .28 + Math.max(0, acceleration) * .1, -.34, .43) * air, 3.6, .66)
    spring('side', T.MathUtils.clamp(force * .24, -.3, .3), 2.8, .68)
    spring('heave', (Math.max(0, -acceleration) * .06 - Math.abs(force) * .035) * air, 3.5, .58)
    spring('steering', T.MathUtils.clamp(angleDifference(at(i + 24).heading, state.heading), -.72, .72) * air, 4, .76)
    const drive = T.MathUtils.clamp(speed / 1.5, 0, 1) * air
    stride += (3.4 + drive * 2.6) * dt
    if (i === 0) stride = 0
    if (frame < count * 2) continue
    samples.heading[i] = Math.atan2(Math.sin(state.heading), Math.cos(state.heading))
    samples.bank[i] = state.bank
    samples.pitch[i] = state.pitch
    samples.side[i] = state.side
    samples.heave[i] = state.heave
    samples.steering[i] = state.steering
    samples.drive[i] = drive
    samples.stride[i] = stride
  }

  function sample(time: number) {
    const frame = (((time % duration) + duration) % duration) * rate
    const index = Math.floor(frame), t = frame - index
    const value = (key: Channel) => {
      const channel = samples[key], b = channel[index % count]
      const read = (offset: number) => {
        const n = channel[(index + offset + count) % count]
        return key === 'heading' ? b + angleDifference(n, b) : n
      }
      // Stride is irrelevant while parked; do not interpolate its reset across
      // the seam. The visible chassis channels use smooth cubic interpolation.
      if (key === 'stride') return index >= count - 1 ? b : b + (read(1) - b) * t
      const a = read(-1), c = read(1), d = read(2)
      return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
    }
    return { heading: value('heading'), bank: value('bank'), pitch: value('pitch'),
      side: value('side'), heave: value('heave'), steering: value('steering'), drive: value('drive'), stride: value('stride') }
  }
  return { sample }
}
