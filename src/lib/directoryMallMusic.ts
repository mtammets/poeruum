import tracks from '../data/mallMusic.json'
import { createMallRoomGraph, type MallRoomEnvironment } from './mallRoomAudio'

export type MallMusicStatus = 'off' | 'loading' | 'playing' | 'paused' | 'error'
type CachedTrack = { controller: AbortController; url?: string }

/** A local, repeating playlist. Playback never depends on a server clock. */
export class DirectoryMallMusic {
  private visible = false
  private requested = false
  private disposed = false
  private index = 0
  private status: MallMusicStatus = 'off'
  private context: AudioContext | null = null
  private graph: ReturnType<typeof createMallRoomGraph> | null = null
  private input: MediaElementAudioSourceNode | null = null
  private environment: MallRoomEnvironment = { room: 'atrium', depth: 0 }
  private cache = new Map<number, CachedTrack>()
  private timer = 0
  private retryTimer = 0
  private attempts = 0
  private progressAt = 0
  private position = 0
  private restorePosition = 0

  constructor(private audio: HTMLAudioElement, private onChange: (enabled: boolean, status: MallMusicStatus) => void) {
    audio.preload = 'none'
    audio.hidden = true
    audio.addEventListener('playing', this.playing)
    audio.addEventListener('timeupdate', this.progress)
    audio.addEventListener('loadedmetadata', this.metadata)
    audio.addEventListener('waiting', this.waiting)
    audio.addEventListener('stalled', this.waiting)
    audio.addEventListener('pause', this.waiting)
    audio.addEventListener('error', this.failed)
    audio.addEventListener('ended', this.ended)
    window.addEventListener('online', this.online)
  }

  private wanted() { return this.requested && this.visible && !this.disposed }
  private notify(status: MallMusicStatus) {
    this.status = status
    if (!this.disposed) this.onChange(this.requested, status)
  }
  private stopTimers() {
    window.clearInterval(this.timer); this.timer = 0
    window.clearTimeout(this.retryTimer); this.retryTimer = 0
  }
  private pause() {
    this.stopTimers()
    this.audio.pause()
    this.graph?.setAudible(false)
    if (this.context) void this.context.suspend().catch(() => {})
    this.notify(this.requested ? 'paused' : 'off')
  }
  private start() {
    if (!this.wanted()) return
    try {
      if (!this.context) {
        this.context = new AudioContext({ latencyHint: 'playback' })
        this.graph = createMallRoomGraph(this.context)
        this.graph.setEnvironment(this.environment)
        this.graph.setVolume(.7)
        this.input = this.context.createMediaElementSource(this.audio)
        this.input.connect(this.graph.input)
      }
      // Both calls start in the user's click stack on the first activation.
      void this.context.resume().catch(() => this.activationFailed())
      this.graph!.setAudible(true)
      if (!this.audio.getAttribute('src')) this.load()
      else if (this.audio.ended) { this.index = (this.index + 1) % tracks.length; this.load() }
      this.notify('loading')
      this.progressAt = performance.now(); this.position = this.audio.currentTime
      if (!this.timer) this.timer = window.setInterval(this.checkProgress, 1000)
      void this.audio.play().catch(error => {
        if (!this.wanted() || error?.name === 'AbortError') return
        if (error?.name === 'NotAllowedError') this.activationFailed()
        else this.failed()
      })
      // Only two compressed files are retained; no PCM decoding or polling.
      this.preload(this.index)
      this.preload((this.index + 1) % tracks.length)
    } catch { this.activationFailed() }
  }
  private activationFailed() {
    if (!this.wanted()) return
    this.requested = false
    this.pause(); this.notify('error')
  }
  private load(position = 0) {
    this.restorePosition = position
    this.audio.src = this.cache.get(this.index)?.url ?? tracks[this.index].src
    this.audio.preload = 'auto'
    this.audio.load()
  }
  private preload(index: number) {
    if (this.cache.has(index) || this.disposed) return
    const entry: CachedTrack = { controller: new AbortController() }
    this.cache.set(index, entry)
    void fetch(tracks[index].src, { cache: 'force-cache', credentials: 'omit',
      signal: AbortSignal.any([entry.controller.signal, AbortSignal.timeout(30000)]) }).then(async response => {
      if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) throw Error('Music unavailable')
      const blob = await response.blob()
      if (blob.size !== tracks[index].bytes) throw Error('Incomplete music file')
      if (!this.disposed && !entry.controller.signal.aborted) entry.url = URL.createObjectURL(blob)
    }).catch(() => { if (this.cache.get(index) === entry) this.cache.delete(index) })
  }
  private metadata = () => {
    if (this.restorePosition > 0 && Number.isFinite(this.audio.duration)) {
      this.audio.currentTime = Math.min(this.restorePosition, Math.max(0, this.audio.duration - .1))
      this.restorePosition = 0
    }
  }
  private playing = () => {
    if (!this.wanted()) { this.audio.pause(); return }
    this.attempts = 0
    window.clearTimeout(this.retryTimer); this.retryTimer = 0
    this.progressAt = performance.now(); this.position = this.audio.currentTime
    this.notify('playing')
  }
  private progress = () => {
    if (this.audio.currentTime > this.position + .01) {
      this.position = this.audio.currentTime; this.progressAt = performance.now()
    }
  }
  private waiting = () => { if (this.wanted() && this.status !== 'error' && !this.audio.ended) this.notify('loading') }
  private checkProgress = () => {
    if (!this.wanted() || this.retryTimer || this.status === 'error') return
    this.progress()
    if (performance.now() - this.progressAt > 12000) this.failed()
  }
  private failed = () => {
    if (!this.wanted() || this.retryTimer || this.status === 'error') return
    this.notify('loading')
    this.attempts++
    if (this.attempts > tracks.length * 2) {
      this.pause()
      this.notify('error'); return
    }
    const position = this.audio.currentTime
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = 0
      if (!this.wanted()) return
      // Retry once, then try the next song; a bad file must not trap the playlist.
      const skip = this.attempts % 2 === 0
      if (skip) this.index = (this.index + 1) % tracks.length
      this.load(skip ? 0 : position)
      this.start()
    }, 2000)
  }
  private ended = () => {
    if (!this.wanted()) return
    this.index = (this.index + 1) % tracks.length
    this.attempts = 0
    this.load(); this.start()
  }
  private online = () => {
    if (!this.wanted() || this.status === 'playing') return
    this.attempts = 0; this.stopTimers()
    this.load(this.audio.currentTime); this.start()
  }
  toggle() {
    if (this.disposed || !this.visible) return
    this.requested = this.status === 'error' || !this.requested
    if (this.requested) { this.attempts = 0; this.start() }
    else {
      this.pause()
      for (const [index, entry] of this.cache) if (!entry.url) { entry.controller.abort(); this.cache.delete(index) }
    }
  }
  setVisible(visible: boolean) {
    if (this.disposed || visible === this.visible) return
    this.visible = visible
    if (visible && this.requested) this.start()
    else if (!visible) this.pause()
  }
  setEnvironment(value: unknown) {
    if (this.disposed || !value || typeof value !== 'object') return
    const { room, depth } = value as Partial<MallRoomEnvironment>
    if (!['atrium', 'shop', 'entrance'].includes(room ?? '') || typeof depth !== 'number' || !Number.isFinite(depth)) return
    this.environment = { room: room!, depth: Math.max(0, Math.min(1, depth)) }
    this.graph?.setEnvironment(this.environment)
  }
  dispose() {
    this.disposed = true; this.pause()
    for (const [event, listener] of Object.entries({ playing: this.playing, timeupdate: this.progress, loadedmetadata: this.metadata,
      waiting: this.waiting, stalled: this.waiting, pause: this.waiting, error: this.failed, ended: this.ended })) this.audio.removeEventListener(event, listener)
    window.removeEventListener('online', this.online)
    this.audio.removeAttribute('src'); this.audio.load()
    for (const entry of this.cache.values()) { entry.controller.abort(); if (entry.url) URL.revokeObjectURL(entry.url) }
    this.cache.clear(); this.input?.disconnect(); this.graph?.dispose()
    if (this.context) void this.context.close().catch(() => {})
  }
}
