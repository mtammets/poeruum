import type { MallRadioMedia, MallRadioState } from '../../shared/mall-radio-server.mjs'
import { createMallRoomGraph, type MallRoomEnvironment } from './mallRoomAudio'
import { ProgrammeAudioMixer } from './mallProgrammeMixer'

type Deck = { audio: HTMLAudioElement; asset: string; playback: string; media: MallRadioMedia | null;
  offset: number; fullClip: boolean; deadline: number; ended: boolean; revision: number }

/** A read-only listener. Siirus chooses every occurrence and transition. */
export class DirectoryMallRadio {
  private visible = false
  private disposed = false
  private requested = false
  private source: MallRadioState | null = null
  private receivedAt = 0
  private timer = 0
  private staleTimer = 0
  private tickTimer = 0
  private request: AbortController | null = null
  private context: AudioContext | null = null
  private graph: ReturnType<typeof createMallRoomGraph> | null = null
  private musicBus: GainNode | null = null
  private mixer = new ProgrammeAudioMixer(() => {})
  private decks: Deck[]
  private active = 0
  private switching = ''
  private overlayLoading = ''
  private cued: { from: string; mediaId: string } | null = null
  private mix: { from: number; to: number; start: number; duration: number } | null = null
  private revision = 0
  private retryAt = 0
  private ducked = false
  private environment: MallRoomEnvironment = { room: 'atrium', depth: 0 }
  private clipCache = new Map<string, { url: string; request: AbortController; pending: Promise<string | null> }>()

  constructor(audio: HTMLAudioElement, private onChange: (enabled: boolean, available: boolean) => void) {
    this.decks = [audio, document.createElement('audio'), document.createElement('audio')].map((element, index) => {
      element.preload = 'none'; element.hidden = true
      element.dataset.radioSlot = String(index)
      if (index) audio.parentNode?.appendChild(element)
      element.addEventListener('ended', this.ended)
      element.addEventListener('error', this.mediaError)
      return { audio: element, asset: '', playback: '', media: null, offset: 0, fullClip: false, deadline: 0, ended: false, revision: 0 }
    })
    this.markActive()
  }
  private available() { return !!this.source && ['live', 'paused', 'buffering'].includes(this.source.state) }
  private audible() { return this.requested && this.visible && !this.disposed && !!this.source && ['live', 'buffering'].includes(this.source.state) }
  private notify() { if (!this.disposed) this.onChange(this.requested, this.available()) }
  private markActive() { this.decks.forEach((d, i) => { d.audio.dataset.radioActive = String(i === this.active) }) }
  private position() {
    const source = this.source
    if (!source?.observedAt) return 0
    const elapsed = source.state === 'live' ? Math.max(0, Date.parse(source.serverNow) - Date.parse(source.observedAt)) / 1000
      + (performance.now() - this.receivedAt) / 1000 : 0
    return Math.max(0, Math.min(source.duration, source.position + elapsed))
  }
  private url(id: string) { return this.clipCache.get(id)?.url || `/api/mall/radio/audio/${id}` }
  private ensureGraph() {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'playback' })
      this.graph = createMallRoomGraph(this.context)
      this.graph.setEnvironment(this.environment)
      this.musicBus = this.context.createGain(); this.musicBus.connect(this.graph.input)
      this.decks.forEach((d, i) => this.mixer.output(this.context!, d.audio, i === 2).connect(i === 2 ? this.graph!.input : this.musicBus!))
    }
    void this.context.resume().catch(() => this.activationFailed())
  }
  private activationFailed() {
    if (this.disposed) return
    this.requested = false; this.silence(); this.releaseDownloads(); this.notify()
  }
  private silence() {
    this.revision++; this.switching = ''; this.overlayLoading = ''
    this.finishMix()
    for (const deck of this.decks) { deck.revision++; deck.audio.pause() }
    window.clearInterval(this.tickTimer); this.tickTimer = 0
    this.graph?.setAudible(false)
    if (this.context) void this.context.suspend().catch(() => {})
  }
  private releaseDownloads() {
    this.cued = null
    for (const deck of this.decks) {
      this.mixer.cancel(deck.audio); deck.audio.removeAttribute('src'); deck.audio.preload = 'none'; deck.audio.load()
      deck.asset = ''; deck.playback = ''; deck.media = null; deck.fullClip = false; deck.ended = false
    }
    for (const entry of this.clipCache.values()) { entry.request.abort(); if (entry.url) URL.revokeObjectURL(entry.url) }
    this.clipCache.clear()
  }
  setEnvironment(value: unknown) {
    if (this.disposed || !value || typeof value !== 'object') return
    const { room, depth } = value as Partial<MallRoomEnvironment>
    if (!['atrium', 'shop', 'entrance'].includes(room ?? '') || typeof depth !== 'number' || !Number.isFinite(depth)) return
    this.environment = { room: room!, depth: Math.max(0, Math.min(1, depth)) }
    this.graph?.setEnvironment(this.environment)
  }
  // Every persistent element is authorized in this exact user-gesture stack.
  toggle() {
    if (this.disposed || !this.visible || (!this.available() && !this.requested)) return
    this.requested = !this.requested
    if (this.requested) {
      try { this.ensureGraph(); this.mixer.activate() } catch { this.activationFailed(); return }
      void this.sync()
    } else { this.silence(); this.releaseDownloads() }
    this.notify(); void this.refresh()
  }
  private async ready(deck: Deck, asset: string) {
    await this.mixer.pending(deck.audio)
    if (!this.audible()) return false
    if (deck.asset !== asset || deck.audio.error) {
      deck.revision++; deck.asset = asset; deck.ended = false
      deck.audio.src = this.url(asset); deck.audio.preload = 'auto'; deck.audio.load()
    }
    const revision = deck.revision
    if (deck.audio.readyState < 3) await new Promise<void>(resolve => {
      const finish = () => { clearTimeout(timer); deck.audio.removeEventListener('canplay', finish); deck.audio.removeEventListener('error', finish); resolve() }
      const timer = window.setTimeout(finish, 10000)
      deck.audio.addEventListener('canplay', finish); deck.audio.addEventListener('error', finish)
    })
    return !this.disposed && this.audible() && revision === deck.revision && deck.audio.readyState >= 3 && !deck.audio.error
  }
  private async play(deck: Deck, position?: number) {
    await this.mixer.pending(deck.audio)
    if (!this.audible() || deck.ended) return false
    this.mixer.beginPlayback(deck.audio)
    if (position !== undefined && Number.isFinite(position)) {
      const target = Math.min(Math.max(0, position), Math.max(0, deck.audio.duration - .02))
      if (Math.abs(deck.audio.currentTime - target) > .04) await new Promise<void>(resolve => {
        const done = () => { clearTimeout(timer); deck.audio.removeEventListener('seeked', done); deck.audio.removeEventListener('error', done); resolve() }
        const timer = window.setTimeout(done, 1500)
        deck.audio.addEventListener('seeked', done); deck.audio.addEventListener('error', done); deck.audio.currentTime = target
      })
    }
    if (!this.audible()) return false
    if (deck.audio.paused) {
      try { await deck.audio.play() }
      catch (error) {
        if (error instanceof DOMException && error.name === 'NotAllowedError') this.activationFailed()
        return false
      }
    }
    if (!this.audible()) { deck.audio.pause(); return false }
    return true
  }
  private finishMix() {
    if (!this.mix) return
    const old = this.decks[this.mix.from]; old.audio.pause()
    this.mixer.setVolume(old.audio, 0)
    this.mixer.setVolume(this.decks[this.active].audio, 1)
    this.mix = null
  }
  private tick = () => {
    if (!this.audible()) return
    const mix = this.mix
    if (mix) {
      const progress = Math.max(0, Math.min(1, (this.decks[mix.to].audio.currentTime - mix.start) / mix.duration))
      this.mixer.setVolume(this.decks[mix.from].audio, Math.cos(progress * Math.PI / 2))
      this.mixer.setVolume(this.decks[mix.to].audio, Math.sin(progress * Math.PI / 2))
      if (progress >= 1 || this.decks[mix.from].audio.ended) this.finishMix()
    }
    const overlay = this.decks[2]
    const duck = !overlay.audio.paused && !overlay.ended && overlay.fullClip
    if (duck !== this.ducked && this.musicBus && this.context) {
      this.ducked = duck
      this.musicBus.gain.setTargetAtTime(duck ? .22 : 1, this.context.currentTime, duck ? .035 : .25)
    }
    this.preload()
  }
  private preload() {
    if (this.mix || this.switching) return
    const source = this.source, next = source?.next, spare = this.decks[1 - this.active]
    if (!source || !next) {
      if (spare.asset && spare.audio.paused && !spare.fullClip) { spare.revision++; spare.audio.removeAttribute('src'); spare.audio.load(); spare.asset = ''; spare.playback = '' }
      return
    }
    const id = next.intro?.id ?? next.id
    const remaining = source.duration - this.position()
    if (next.kind === 'music' && remaining > 10) {
      if (spare.asset && spare.asset !== id) { spare.revision++; spare.audio.pause(); spare.audio.removeAttribute('src'); spare.audio.load(); spare.asset = ''; spare.playback = '' }
      return
    }
    if (spare.asset !== id) { this.mixer.setVolume(spare.audio, 0); void this.ready(spare, id) }
    if (next.intro) this.cacheClip(next.id)
    if (this.decks[this.active].media?.intro) this.cacheClip(this.decks[this.active].media!.id)
  }
  private cacheClip(id: string) {
    if (this.clipCache.has(id)) return
    while (this.clipCache.size >= 3) {
      const first = this.clipCache.entries().next().value!
      first[1].request.abort(); if (first[1].url) URL.revokeObjectURL(first[1].url); this.clipCache.delete(first[0])
    }
    const request = new AbortController(), entry = { url: '', request, pending: Promise.resolve<string | null>(null) }
    entry.pending = fetch(`/api/mall/radio/audio/${id}`, { credentials: 'omit', signal: request.signal }).then(async response => {
      if (!response.ok || Number(response.headers.get('content-length')) > 32 * 1024 * 1024) return null
      const blob = await response.blob()
      if (this.disposed || request.signal.aborted || blob.size > 32 * 1024 * 1024) return null
      entry.url = URL.createObjectURL(blob); return entry.url
    }).catch(() => null)
    this.clipCache.set(id, entry)
  }
  private async sync() {
    if (!this.audible()) { this.silence(); if (!this.available()) this.releaseDownloads(); return }
    const source = this.source!
    try { this.ensureGraph() } catch { this.activationFailed(); return }
    this.graph!.setVolume(source.volume); this.graph!.setAudible(true)
    if (!this.tickTimer) this.tickTimer = window.setInterval(this.tick, 50)
    // Buffering is not a pause. Keep the audible tail while Siirus loads.
    if (source.state === 'buffering') return
    const media = source.media ?? (source.trackId ? { id: source.trackId, kind: 'music' as const } : null)
    if (!media || !source.playbackId) return
    void this.syncOverlay()
    const current = this.decks[this.active]
    if (this.cued) {
      // The exact next notice came from Siirus's rundown. Its first samples
      // need not wait for the following heartbeat to cross both servers.
      if (source.playbackId === this.cued.from) { if (!current.ended) await this.play(current); return }
      if (media.id === this.cued.mediaId) current.playback = source.playbackId
      else current.fullClip = false
      this.cued = null
    }
    if (current.playback === source.playbackId && current.audio.error && performance.now() >= this.retryAt) current.playback = ''
    if (current.playback === source.playbackId) {
      if (current.ended) return // An old heartbeat must never replay ended audio.
      if (current.audio.readyState >= 3 && !this.switching) {
        const target = this.position() - current.offset
        // Only joining/resuming or substantial clock drift warrants a seek.
        const align = !current.fullClip && !current.audio.seeking && target < current.audio.duration - 2
          && (current.audio.paused || Math.abs(current.audio.currentTime - target) > 4)
        await this.play(current, align ? target : undefined)
      }
      return
    }
    // Heard messages finish in full despite the two network round trips.
    if (current.fullClip && !current.ended && performance.now() < current.deadline) { await this.play(current); return }
    if (this.switching || performance.now() < this.retryAt) return
    this.finishMix()
    const key = source.playbackId, revision = this.revision
    this.switching = key
    const previousIndex = this.active, previous = this.decks[previousIndex]
    const hasTail = !!previous.playback && !previous.audio.paused && !previous.ended && !this.mixer.isPriming(previous.audio)
    const nextIndex = hasTail || previous.playback ? 1 - previousIndex : previousIndex, next = this.decks[nextIndex]
    const fullClip = media.kind === 'announcement', startAtBeginning = fullClip && !!previous.playback
    const position = startAtBeginning ? 0 : this.position()
    const intro = !!media.intro && position < media.intro.duration
    const asset = intro ? media.intro!.id : media.id, offset = intro ? 0 : media.intro?.duration ?? 0
    this.mixer.setVolume(next.audio, 0)
    try {
      if (!await this.ready(next, asset) || revision !== this.revision || this.source?.playbackId !== key) return
      next.ended = false
      if (!await this.play(next, startAtBeginning ? 0 : Math.max(0, this.position() - offset))) return
      if (revision !== this.revision || this.source?.playbackId !== key) { next.audio.pause(); return }
      next.playback = key; next.media = media; next.offset = offset; next.fullClip = fullClip
      next.deadline = performance.now() + (Math.max(1, source.duration) + 15) * 1000
      this.active = nextIndex; this.markActive()
      const fade = source.crossfade
      const seconds = hasTail && fade?.fromPlaybackId === previous.playback
        ? Math.max(.12, fade.duration - Math.max(0, this.position() - (fade.start ?? 0))) : .12
      if (hasTail && nextIndex !== previousIndex) this.mix = { from: previousIndex, to: nextIndex, start: next.audio.currentTime, duration: seconds }
      else this.mixer.setVolume(next.audio, 1)
      if (intro) this.cacheClip(media.id)
      this.tick()
    } finally {
      if (this.switching === key) { this.switching = ''; this.retryAt = performance.now() + 500 }
    }
  }
  private async syncOverlay() {
    const tail = this.source?.overlay, deck = this.decks[2]
    if (tail && deck.playback === tail.playbackId) { if (!deck.ended) await this.play(deck); return }
    if (!tail || this.overlayLoading) return
    if (deck.fullClip && !deck.ended && !deck.audio.paused) return
    const key = tail.playbackId, revision = this.revision; this.overlayLoading = key
    try {
      if (!await this.ready(deck, tail.media.id) || revision !== this.revision || this.source?.overlay?.playbackId !== key) return
      deck.ended = false
      if (!await this.play(deck, 0)) return
      deck.playback = key; deck.media = tail.media; deck.fullClip = tail.duckMusic
      this.mixer.setVolume(deck.audio, 1); this.tick()
    } finally { if (this.overlayLoading === key) this.overlayLoading = '' }
  }
  private ended = (event: Event) => {
    const deck = this.decks.find(d => d.audio === event.target)
    if (!deck || this.mixer.isPriming(deck.audio)) return
    if (deck === this.decks[this.active] && deck.media?.intro && deck.asset === deck.media.intro.id) {
      deck.ended = true
      void this.continueMessage(deck); return
    }
    deck.ended = true; deck.fullClip = false; this.tick()
    if (deck === this.decks[this.active]) { void this.followNoticeCue(deck); void this.refresh() }
  }
  private async followNoticeCue(previous: Deck) {
    const source = this.source, media = source?.next
    if (!this.audible() || source?.state !== 'live' || source.playbackId !== previous.playback || media?.kind !== 'announcement') {
      await this.sync(); return
    }
    this.finishMix()
    const from = previous.playback, key = `cue:${from}:${media.id}`, revision = this.revision
    const index = 1 - this.active, deck = this.decks[index]
    this.switching = key
    try {
      if (!await this.ready(deck, media.intro?.id ?? media.id) || revision !== this.revision) return
      // A newer source report wins if it changes the planned next clip.
      if (this.source?.playbackId !== from && this.source?.media?.id !== media.id) return
      deck.ended = false
      if (!await this.play(deck, 0) || revision !== this.revision) return
      deck.playback = key; deck.media = media; deck.offset = 0; deck.fullClip = true
      deck.deadline = performance.now() + 1830000
      this.active = index; this.cued = { from, mediaId: media.id }; this.markActive()
      this.mixer.setVolume(deck.audio, 1)
      if (media.intro) this.cacheClip(media.id)
    } finally { if (this.switching === key) this.switching = '' }
  }
  private async continueMessage(deck: Deck) {
    const media = deck.media!, key = deck.playback, revision = this.revision
    this.switching = key
    try {
      await this.clipCache.get(media.id)?.pending
      if (!await this.ready(deck, media.id) || revision !== this.revision) return
      deck.offset = media.intro!.duration; deck.ended = false
      this.mixer.setVolume(deck.audio, 1); await this.play(deck, 0)
    } finally { if (this.switching === key) this.switching = '' }
  }
  private mediaError = () => { this.retryAt = performance.now() + 2000 }
  setVisible(visible: boolean) {
    if (this.visible === visible || this.disposed) return
    this.visible = visible; window.clearTimeout(this.timer)
    if (visible) void this.refresh()
    else { this.request?.abort(); this.silence(); this.releaseDownloads() }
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
      if (source.observedAt && this.source?.observedAt && Date.parse(source.observedAt) < Date.parse(this.source.observedAt)) return
      this.source = source.version === 1 && ['live', 'paused', 'buffering', 'unavailable'].includes(source.state) ? source : null
      this.receivedAt = performance.now(); window.clearTimeout(this.staleTimer)
      const remaining = source.observedAt ? 15000 - (Date.parse(source.serverNow) - Date.parse(source.observedAt)) : 0
      if (this.available()) this.staleTimer = window.setTimeout(() => {
        this.source = null; this.silence(); this.releaseDownloads(); this.notify()
      }, Math.max(0, remaining))
      void this.sync(); this.notify()
    } catch {
      // A single lost poll must not cut buffered music. The original freshness
      // deadline still silences it after 15 seconds without a valid heartbeat.
      if (!this.source && !this.disposed && this.visible) { this.silence(); this.notify() }
    } finally {
      window.clearTimeout(timeout)
      if (this.request === request) this.request = null
      if (this.visible && !this.disposed) this.timer = window.setTimeout(() => { void this.refresh() }, this.requested ? 1000 : 10000)
    }
  }
  dispose() {
    this.disposed = true; this.request?.abort(); this.silence()
    window.clearTimeout(this.timer); window.clearTimeout(this.staleTimer)
    this.decks.forEach((deck, i) => {
      this.mixer.cancel(deck.audio); deck.audio.removeEventListener('ended', this.ended); deck.audio.removeEventListener('error', this.mediaError)
      deck.audio.pause(); deck.audio.removeAttribute('src'); deck.audio.load(); if (i) deck.audio.remove()
    })
    for (const entry of this.clipCache.values()) { entry.request.abort(); if (entry.url) URL.revokeObjectURL(entry.url) }
    this.clipCache.clear(); this.musicBus?.disconnect(); this.graph?.dispose()
    if (this.context) void this.context.close().catch(() => {})
    this.graph = null; this.context = null; this.musicBus = null
  }
}
