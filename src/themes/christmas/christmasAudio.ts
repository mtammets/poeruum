import { publicAssetUrl } from '../../lib/publicAssetUrl'
import { christmasStoryTime, deliveryStops, loadingEnd, parcelTiming, personalDelivery,
  santaDeliveryDuration, santaLandingPhase, santaTakeoffPhase } from './christmasStory'

type Sound = 'bells' | 'parcel' | 'paper' | 'door' | 'snow' | 'air' | 'gift'
type Cue = { at: number; sound: Sound; gain: number; rate: number; pan: number }

// Small, deterministic cues follow the same clock as the parcels and actors.
// No wall-clock timers: a pause, hidden tab or slow frame cannot queue old sounds.
const cues: Cue[] = []
function cue(at: number, sound: Sound, gain: number, rate = 1, pan = 0) {
  cues.push({ at, sound, gain, rate, pan })
}
deliveryStops.forEach((stop, index) => {
  const timing = parcelTiming(index)
  cue(loadingEnd(index), 'paper', .17, .95 + index * .045, -.12)
  cue(timing.start + .05, 'door', .12, 1, .12)
  cue(timing.finish, 'door', .07, 1.2, .12)
  if (stop.kind === 'drop') {
    cue(timing.release + .12, 'air', .07, 1.65)
    cue(timing.impact, 'parcel', .26, 1 - index * .04)
    cue(timing.impact + .08, 'gift', .1, 1, .08)
    cue(timing.liftEnd - .12, 'paper', .1, 1.1)
  }
})
const flights = [
  [santaTakeoffPhase, deliveryStops[0].arrival],
  ...deliveryStops.slice(0, -1).map((stop, i) => [stop.departure, deliveryStops[i + 1].arrival]),
  [deliveryStops[3].departure, santaLandingPhase],
]
flights.forEach(([start, end]) => {
  cue(start + .15, 'air', .11, .8, -.1)
  for (let at = start + .3, i = 0; at < end - .3; at += .64, i++) {
    const swell = Math.sin((at - start) / (end - start) * Math.PI)
    cue(at, 'bells', .05 + swell * .04, 1 + (i % 3 - 1) * .035, Math.sin(i * 1.3) * .18)
  }
})
cue(deliveryStops[3].arrival, 'snow', .18, .65)
cue(santaLandingPhase, 'snow', .18, .65)
cue(santaLandingPhase - 1.25, 'door', .13, .85, -.1)
cue(personalDelivery.giveEnd, 'gift', .16)
for (const [start, end] of [
  [personalDelivery.exitEnd, personalDelivery.walkEnd],
  [personalDelivery.returnStart, personalDelivery.returnEnd],
]) {
  // Santa's legs swing at nine radians per story second; alternate footfalls.
  for (let step = Math.ceil((start * 9 - Math.PI / 2) / Math.PI); ; step++) {
    const at = (Math.PI / 2 + step * Math.PI) / 9
    if (at >= end) break
    cue(at, 'snow', .12, step % 2 ? 1.06 : .96, step % 2 ? .08 : -.08)
  }
}
cues.sort((a, b) => a.at - b.at)

function createSounds(context: AudioContext): Record<Sound, AudioBuffer> {
  const rate = 24000
  let seed = 1205
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1 }
  function make(duration: number, sample: (time: number, noise: number, low: number) => number) {
    const buffer = context.createBuffer(1, Math.ceil(duration * rate), rate)
    const data = buffer.getChannelData(0)
    let low = 0
    for (let i = 0; i < data.length; i++) {
      const time = i / rate, noise = random()
      low += (noise - low) * .16
      // Short attacks and zero-valued tails prevent clicks at either end.
      const envelope = Math.min(1, time / .005) * Math.min(1, (duration - time) / .025)
      data[i] = sample(time, noise, low) * envelope
    }
    return buffer
  }
  const tau = Math.PI * 2
  const bell = (t: number, frequency: number) => t < 0 ? 0
    : (Math.sin(tau * frequency * t) + .4 * Math.sin(tau * frequency * 2.76 * t)
      + .22 * Math.sin(tau * frequency * 4.07 * t)) * Math.exp(-t * 13) * .38
  return {
    bells: make(.45, t => bell(t, 1760) + bell(t - .065, 2093) * .65),
    parcel: make(.36, (t, _noise, low) => (.68 * Math.sin(tau * (85 * t - 45 * t * t))
      + low * .8) * Math.exp(-t * 17)),
    paper: make(.28, (t, noise, low) => (noise - low) * .55
      * Math.pow(Math.sin(Math.PI * t / .28), 2) * (.5 + .5 * Math.sin(t * 130) ** 2)),
    door: make(.42, (t, _noise, low) => (Math.sin(tau * (180 * t - 55 * t * t)) * .2
      + Math.sin(tau * 385 * t) * .13 + low * .3) * Math.exp(-t * 10)),
    snow: make(.2, (t, noise, low) => (low * 1.1 + noise * .16
      + Math.sin(tau * 95 * t) * .2) * Math.sin(Math.PI * t / .2) * Math.exp(-t * 9)),
    air: make(.85, (t, noise, low) => (low * 1.6 + noise * .06) * Math.sin(Math.PI * t / .85) ** 2),
    gift: make(.85, t => bell(t, 784) + bell(t - .12, 987.77) * .8 + bell(t - .24, 1174.66) * .65),
  }
}

export class ChristmasAudio {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private music: HTMLAudioElement | null = null
  private sounds: Record<Sound, AudioBuffer> | null = null
  private voices = new Set<AudioBufferSourceNode>()
  private playPending = false
  private disposed = false
  private running = false
  private needsTimelineReset = true
  private previous = 0
  private cycle = 0
  private nextCue = 0
  enabled = false

  constructor(private onChange: (enabled: boolean) => void) {}

  // Called directly from the scene click, before any await. Both the media
  // element and AudioContext are unlocked in that gesture (including on iOS).
  toggle() {
    if (this.disposed) return
    this.enabled = !this.enabled
    this.needsTimelineReset = true
    this.onChange(this.enabled)
    try {
      if (this.enabled && !this.context) this.create()
      this.sync(this.enabled)
    } catch { this.fail() }
  }

  private create() {
    const Audio = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Audio) throw new Error('Audio is unavailable')
    const context = new Audio({ latencyHint: 'interactive' })
    this.context = context
    const master = context.createGain()
    master.gain.value = 0
    master.connect(context.destination)
    this.master = master
    this.sounds = createSounds(context)
    const music = new window.Audio()
    this.music = music
    music.loop = true
    music.preload = 'auto'
    music.src = publicAssetUrl('/audio/christmas/christmas-village.mp3')
    music.addEventListener('error', () => { if (this.music === music) this.fail() })
    const level = context.createGain()
    level.gain.value = .56
    context.createMediaElementSource(music).connect(level)
    level.connect(master)
  }

  setRunning(running: boolean) {
    if (this.running === running) return
    this.running = running
    this.needsTimelineReset = true
    this.sync()
  }

  private sync(unlock = false) {
    const context = this.context, music = this.music, master = this.master
    if (!context || !music || !master || this.disposed) return
    const audible = this.enabled && this.running
    master.gain.cancelScheduledValues(context.currentTime)
    master.gain.setTargetAtTime(audible ? .8 : 0, context.currentTime, .06)
    if (!audible && !unlock) {
      music.pause()
      this.stopEffects()
      void context.suspend().catch(() => {})
      return
    }
    void context.resume().then(() => {
      if (this.context === context && (!this.enabled || !this.running)) this.sync()
    }).catch(() => { if (this.context === context) this.fail() })
    if (!music.paused || this.playPending) return
    this.playPending = true
    void music.play().then(() => {
      if (this.music !== music) return
      this.playPending = false
      if (!this.enabled || !this.running) this.sync()
    }).catch((error: unknown) => {
      if (this.music !== music) return
      this.playPending = false
      if (error instanceof DOMException && error.name === 'AbortError') {
        // A quick mute/pause can interrupt a pending play. Retry only if the
        // latest user intent is still to listen, not on a stale promise.
        if (this.enabled && this.running) this.sync()
      } else if (this.enabled) this.fail()
    })
  }

  update(worldTime: number) {
    if (!this.enabled || !this.running || this.context?.state !== 'running') {
      this.needsTimelineReset = true
      return
    }
    const time = christmasStoryTime(worldTime)
    if (this.needsTimelineReset || time < this.previous || time - this.previous > .25) {
      this.cycle = Math.floor(time / santaDeliveryDuration)
      this.nextCue = cues.findIndex(cue => cue.at > time % santaDeliveryDuration)
      if (this.nextCue < 0) { this.nextCue = 0; this.cycle++ }
      this.needsTimelineReset = false
    } else {
      while (this.cycle * santaDeliveryDuration + cues[this.nextCue].at <= time) {
        this.play(cues[this.nextCue])
        if (++this.nextCue === cues.length) { this.nextCue = 0; this.cycle++ }
      }
    }
    this.previous = time
  }

  private play(cue: Cue) {
    const context = this.context
    if (!context || !this.master || !this.sounds || this.voices.size >= 16) return
    const source = context.createBufferSource(), gain = context.createGain(), pan = context.createStereoPanner()
    source.buffer = this.sounds[cue.sound]
    source.playbackRate.value = cue.rate
    gain.gain.value = cue.gain
    pan.pan.value = cue.pan
    source.connect(gain).connect(pan).connect(this.master)
    this.voices.add(source)
    source.onended = () => { source.disconnect(); gain.disconnect(); pan.disconnect(); this.voices.delete(source) }
    source.start()
  }

  private stopEffects() {
    for (const voice of this.voices) { voice.stop(); voice.disconnect() }
    this.voices.clear()
  }

  private release() {
    this.stopEffects()
    if (this.music) {
      const music = this.music
      this.music = null
      music.pause()
      music.removeAttribute('src')
      music.load()
    }
    const context = this.context
    this.context = null
    this.master = null
    this.sounds = null
    this.playPending = false
    if (context && context.state !== 'closed') void context.close().catch(() => {})
  }

  private fail() {
    this.enabled = false
    this.release()
    if (!this.disposed) this.onChange(false)
  }

  dispose() {
    this.disposed = true
    this.enabled = false
    this.release()
  }
}
