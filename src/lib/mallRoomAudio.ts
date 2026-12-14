export type MallRoomEnvironment = { room: 'atrium' | 'shop' | 'entrance'; depth: number }

const settings = {
  atrium: { level: .115, cutoff: 2850, wet: .23, dry: .62 },
  shop: { level: .037, cutoff: 1050, wet: .26, dry: .37 },
  entrance: { level: .065, cutoff: 2100, wet: .20, dry: .48 },
}

/** Same speaker filtering and four damped reflections as the Pi's radio/room-audio.js.
 * Own nodes only: no interception of AudioNode.prototype or changes to Siirus.
 */
export function createMallRoomGraph(context: BaseAudioContext) {
  const nodes: AudioNode[] = []
  const keep = <T extends AudioNode>(node: T): T => { nodes.push(node); return node }
  const input = keep(context.createGain())
  input.gain.value = 0
  const highpass = keep(context.createBiquadFilter())
  highpass.type = 'highpass'; highpass.frequency.value = 360; highpass.Q.value = .7
  const presence = keep(context.createBiquadFilter())
  presence.type = 'peaking'; presence.frequency.value = 1450; presence.Q.value = .85; presence.gain.value = 3
  const lowpass = keep(context.createBiquadFilter())
  lowpass.type = 'lowpass'; lowpass.frequency.value = 3100; lowpass.Q.value = .7
  const dry = keep(context.createGain()), sum = keep(context.createGain())
  const occlusion = keep(context.createBiquadFilter())
  occlusion.type = 'lowpass'; occlusion.frequency.value = 2850; occlusion.Q.value = .6
  const output = keep(context.createGain()), gate = keep(context.createGain())
  gate.gain.value = 0
  const limiter = keep(context.createDynamicsCompressor())
  limiter.threshold.value = -9; limiter.knee.value = 9; limiter.ratio.value = 3
  limiter.attack.value = .005; limiter.release.value = .2
  input.connect(highpass); highpass.connect(presence); presence.connect(lowpass)
  lowpass.connect(dry); dry.connect(sum)
  const reflections = [.071, .113, .173, .211].map((time, index) => {
    const delay = keep(context.createDelay(.3)); delay.delayTime.value = time
    const damp = keep(context.createBiquadFilter()); damp.type = 'lowpass'; damp.frequency.value = 1750
    const feedback = keep(context.createGain()); feedback.gain.value = .58
    const wet = keep(context.createGain()), pan = keep(context.createStereoPanner())
    pan.pan.value = [-.7, .55, -.25, .75][index]
    lowpass.connect(delay); delay.connect(damp); damp.connect(feedback); feedback.connect(delay)
    damp.connect(wet); wet.connect(pan); pan.connect(sum)
    return wet
  })
  sum.connect(occlusion); occlusion.connect(output); output.connect(limiter)
  limiter.connect(gate); gate.connect(context.destination)
  let environment: MallRoomEnvironment | null = null, volume: number | null = null, audible = false
  function setEnvironment(next: MallRoomEnvironment) {
    if (environment?.room === next.room && environment.depth === next.depth) return
    const config = settings[next.room], distance = next.room === 'shop' ? next.depth : 0
    const target = (param: AudioParam, value: number) => {
      if (!environment) param.value = value
      else { param.cancelScheduledValues(context.currentTime); param.setTargetAtTime(value, context.currentTime, .3) }
    }
    target(output.gain, config.level * (1 - distance * .4))
    target(occlusion.frequency, config.cutoff * (1 - distance * .35))
    target(dry.gain, config.dry)
    for (const wet of reflections) target(wet.gain, config.wet)
    environment = next
  }
  setEnvironment({ room: 'atrium', depth: 0 })
  return {
    input, setEnvironment,
    setVolume(value: number) {
      const next = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0
      if (next === volume) return
      input.gain.cancelScheduledValues(context.currentTime)
      // Joining a silent Siirus source must never briefly start at full volume.
      if (volume === null || next === 0) input.gain.setValueAtTime(next, context.currentTime)
      else input.gain.setTargetAtTime(next, context.currentTime, .08)
      volume = next
    },
    setAudible(next: boolean) {
      if (next === audible) return
      audible = next; gate.gain.cancelScheduledValues(context.currentTime)
      // Silence the whole graph, including its reflection tail, on mute/hide.
      if (!next) gate.gain.setValueAtTime(0, context.currentTime)
      else gate.gain.setTargetAtTime(1, context.currentTime, .08)
    },
    dispose() { for (const node of nodes) node.disconnect() },
  }
}
