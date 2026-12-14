import type { MallRadioState } from '../../shared/mall-radio-server.mjs'
import { createMallRoomGraph, type MallRoomEnvironment } from './mallRoomAudio'

/** A listener follows Siirus's current occurrence; it never chooses a next song. */
export class DirectoryMallRadio {
  private visible = false
  private disposed = false
  private requested = false
  private source: MallRadioState | null = null
  private receivedAt = 0
  private timer = 0
  private staleTimer = 0
  private request: AbortController | null = null
  private playback = ''
  private generation = 0
  private pending = false
  private context: AudioContext | null = null
  private graph: ReturnType<typeof createMallRoomGraph> | null = null
  private mediaSource: MediaElementAudioSourceNode | null = null
  private environment: MallRoomEnvironment = { room: 'atrium', depth: 0 }

  constructor(private audio: HTMLAudioElement, private onChange: (enabled: boolean, available: boolean) => void) {
    audio.preload = 'none'
    audio.addEventListener('loadedmetadata', this.align)
    audio.addEventListener('ended', this.ended)
    audio.addEventListener('error', this.failed)
  }

  private available() { return this.source?.state === 'live' || this.source?.state === 'paused' }
  private notify() { if (!this.disposed) this.onChange(this.requested, this.available()) }
  private audible() { return this.requested && this.visible && this.source?.state === 'live' && !this.disposed }
  private position() {
    const source = this.source
    if (!source?.observedAt) return 0
    const elapsed = source.state === 'live' ? Math.max(0, Date.parse(source.serverNow) - Date.parse(source.observedAt)) / 1000
      + (performance.now() - this.receivedAt) / 1000 : 0
    return Math.max(0, Math.min(source.duration, source.position + elapsed))
  }
  private align = () => {
    if (!this.audio.readyState || !this.source || this.playback !== this.source.playbackId) return
    const target = Math.min(this.position(), Math.max(0, this.audio.duration - .05))
    if (Number.isFinite(target) && Math.abs(this.audio.currentTime - target) > 1.25) this.audio.currentTime = target
  }
  private ended = () => { if (this.visible && this.requested) void this.refresh() }
  private silence() {
    this.audio.pause(); this.graph?.setAudible(false)
    if (this.context) void this.context.suspend().catch(() => {})
  }
  private failed = () => {
    this.requested = false; this.pending = false; this.generation++
    this.silence(); this.notify()
  }

  setEnvironment(value: unknown) {
    if (this.disposed || !value || typeof value !== 'object') return
    const { room, depth } = value as Partial<MallRoomEnvironment>
    if (!['atrium', 'shop', 'entrance'].includes(room ?? '') || typeof depth !== 'number' || !Number.isFinite(depth)) return
    this.environment = { room: room!, depth: Math.max(0, Math.min(1, depth)) }
    this.graph?.setEnvironment(this.environment)
  }

  private resumeRoom() {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'playback' })
      this.graph = createMallRoomGraph(this.context)
      this.mediaSource = this.context.createMediaElementSource(this.audio)
      this.mediaSource.connect(this.graph.input)
      this.graph.setEnvironment(this.environment)
    }
    // Both resume() and media.play() are invoked in the original tap stack.
    // Calling resume again also orders it after any pending suspend from mute.
    void this.context.resume().catch(() => { if (!this.disposed) this.failed() })
  }

  // Called directly from a click/tap. No fetch/await precedes play(), so the
  // same media element receives the browser's user activation on mobile too.
  toggle() {
    if (this.disposed || !this.visible || (!this.available() && !this.requested)) return
    this.requested = !this.requested
    if (this.requested) this.sync(true)
    else { this.silence(); this.notify() }
    void this.refresh()
  }

  private sync(unlock = false) {
    const source = this.source
    if (!this.requested || !this.visible || !source?.trackId || !source.playbackId || !this.available()) {
      this.silence(); return
    }
    if (this.playback !== source.playbackId || this.audio.error) {
      this.generation++; this.pending = false; this.playback = source.playbackId
      this.audio.src = `/api/mall/radio/audio/${source.trackId}`
    }
    if (!this.audible() && !unlock) { this.silence(); return }
    try { this.resumeRoom() } catch { this.failed(); return }
    // Volume belongs to the graph: mobile Safari may ignore media.volume.
    this.audio.volume = 1
    this.audio.muted = !this.audible()
    this.graph?.setVolume(source.volume)
    this.graph?.setAudible(this.audible())
    this.align()
    if (this.pending || !this.audio.paused) { this.notify(); return }
    const generation = this.generation
    this.pending = true
    void this.audio.play().then(() => {
      if (this.disposed || generation !== this.generation) return
      this.pending = false
      if (!this.audible()) this.silence()
      this.notify()
    }).catch((error: unknown) => {
      if (this.disposed || generation !== this.generation) return
      this.pending = false
      if (error instanceof DOMException && error.name === 'AbortError') {
        if (this.audible()) this.sync()
      } else if (this.requested) this.failed()
    })
  }

  setVisible(visible: boolean) {
    if (this.visible === visible || this.disposed) return
    this.visible = visible
    window.clearTimeout(this.timer)
    if (visible) void this.refresh()
    else { this.request?.abort(); this.silence() }
  }

  private async refresh() {
    if (this.disposed || !this.visible || this.request) return
    window.clearTimeout(this.timer)
    const request = new AbortController(); this.request = request
    const timeout = window.setTimeout(() => request.abort(), 8000)
    try {
      const response = await fetch('/api/mall/radio', { signal: request.signal, credentials: 'omit', cache: 'no-store' })
      if (!response.ok) throw Error('Radio unavailable')
      const source = await response.json() as MallRadioState
      if (this.disposed || !this.visible) return
      this.source = source.version === 1 && ['live', 'paused', 'unavailable'].includes(source.state) ? source : null
      this.receivedAt = performance.now()
      window.clearTimeout(this.staleTimer)
      const remaining = source.observedAt ? 15000 - (Date.parse(source.serverNow) - Date.parse(source.observedAt)) : 0
      if (this.available()) this.staleTimer = window.setTimeout(() => {
        this.source = null; this.silence(); this.notify()
      }, Math.max(0, remaining))
      this.sync(); this.notify()
    } catch {
      if (!this.disposed && this.visible) { this.source = null; this.silence(); this.notify() }
    } finally {
      window.clearTimeout(timeout)
      if (this.request === request) this.request = null
      if (this.visible && !this.disposed) this.timer = window.setTimeout(() => { void this.refresh() }, this.requested ? 2000 : 10000)
    }
  }

  dispose() {
    this.disposed = true; this.generation++; this.request?.abort()
    window.clearTimeout(this.timer); window.clearTimeout(this.staleTimer)
    this.audio.removeEventListener('loadedmetadata', this.align)
    this.audio.removeEventListener('ended', this.ended)
    this.audio.removeEventListener('error', this.failed)
    this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load()
    this.mediaSource?.disconnect(); this.graph?.dispose()
    if (this.context) void this.context.close().catch(() => {})
    this.mediaSource = null; this.graph = null; this.context = null
  }
}
