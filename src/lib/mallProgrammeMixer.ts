// Shared Siirus mixer, copied from lib/programme-audio-mixer.ts (ff54c2a).
// Keep activation and gain-envelope fixes aligned with the Siirus player.
/** iOS ignores HTMLMediaElement.volume. Keep both persistent elements behind
 * individual Web Audio gains and authorize both in the same user gesture. */
type Channel = {
  output: GainNode;
  volume: number;
  authorized: boolean;
  priming: boolean;
  pending: Promise<void> | null;
  cancel: (() => void) | null;
  optional: boolean;
};

let activationAudio: string | undefined;
function silentAudio() {
  if (activationAudio) return activationAudio;
  // A short local PCM source: activation never waits for a network request.
  const bytes = new Uint8Array(44 + 2000);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => [...value].forEach((c, i) => { bytes[offset + i] = c.charCodeAt(0); });
  text(0, "RIFF"); view.setUint32(4, bytes.length - 8, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, "data"); view.setUint32(40, 2000, true);
  // blob: is already permitted by the application's media CSP.
  activationAudio = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
  return activationAudio;
}

export class ProgrammeAudioMixer {
  private channels = new Map<HTMLAudioElement, Channel>();
  private pendingVolumes = new WeakMap<HTMLAudioElement, number>();
  private context: AudioContext | null = null;
  constructor(private changed: (ready: boolean) => void, private readonly usesSystemVolume = false) {}

  output(context: AudioContext, audio: HTMLAudioElement, optional = false): AudioNode {
    const existing = this.channels.get(audio);
    if (existing) return existing.output;
    if (this.context && this.context !== context) throw new Error("Audio mixer context changed");
    const output = context.createGain();
    // Check support before taking ownership of the element's audible output.
    if (!output.gain) throw new Error("Audio gain unavailable");
    // On iOS the listener owns the system/Bluetooth volume. Never copy that
    // level into the software gain or write native volume, even before setup.
    const volume = this.pendingVolumes.get(audio) ?? (this.usesSystemVolume ? 1 : audio.volume);
    output.gain.value = volume;
    context.createMediaElementSource(audio).connect(output);
    this.context = context;
    this.channels.set(audio, { output, volume, authorized: false, priming: false, pending: null, cancel: null, optional });
    this.pendingVolumes.delete(audio);
    if (!this.usesSystemVolume) audio.volume = 1;
    return output;
  }

  setVolume(audio: HTMLAudioElement, volume: number) {
    const channel = this.channels.get(audio);
    if (!channel) {
      if (this.usesSystemVolume) this.pendingVolumes.set(audio, volume);
      else audio.volume = volume;
      return;
    }
    channel.volume = volume;
    if (!channel.priming) {
      const gain = channel.output.gain, now = this.context?.currentTime ?? 0;
      if (typeof gain.setTargetAtTime === "function") {
        if (typeof gain.cancelAndHoldAtTime === "function") gain.cancelAndHoldAtTime(now);
        else gain.cancelScheduledValues(now);
        gain.setTargetAtTime(volume, now, .003);
      } else gain.value = volume;
    }
  }

  rampVolume(audio: HTMLAudioElement, volume: number, seconds: number) {
    const channel = this.channels.get(audio);
    if (!channel || !this.context || typeof channel.output.gain.linearRampToValueAtTime !== "function") { this.setVolume(audio, volume); return; }
    const gain = channel.output.gain, now = this.context.currentTime;
    if (typeof gain.cancelAndHoldAtTime === "function") gain.cancelAndHoldAtTime(now);
    else { gain.cancelScheduledValues(now); gain.setValueAtTime(gain.value, now); }
    // Holding a setTargetAtTime envelope does not establish a ramp's start
    // event. Without this anchor browsers can jump straight to the end value.
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(volume, now + seconds);
    channel.volume = volume;
  }

  // A deferred setting has not attenuated native playback yet.
  volume(audio: HTMLAudioElement) { return this.channels.get(audio)?.volume ?? (this.usesSystemVolume ? 1 : audio.volume); }
  isPriming(audio: HTMLAudioElement) { return audio.dataset.audioPriming === "true"; }
  isAuthorized(audio: HTMLAudioElement) { return this.channels.get(audio)?.authorized === true; }
  pending(audio: HTMLAudioElement) { return this.channels.get(audio)?.pending; }
  beginPlayback(audio: HTMLAudioElement) { delete audio.dataset.audioPriming; }
  cancel(audio: HTMLAudioElement) { this.channels.get(audio)?.cancel?.(); }

  /** Must be called synchronously by a click/key handler, before any await.
   * Native mute is deliberately not used: muted autoplay doesn't authorize the
   * element for the next audible song or announcement. */
  activate() {
    const context = this.context;
    if (!context || this.channels.size < 2) return;
    const resumed = context.state === "running" ? Promise.resolve() : context.resume();
    const entries = [...this.channels];
    const attempts = entries.map(([audio, channel]) => {
      if (channel.authorized) return Promise.resolve();
      if (channel.pending) return channel.pending;
      const paused = audio.paused;
      const muted = audio.muted;
      const position = audio.currentTime;
      const placeholder = !audio.getAttribute("src") && !audio.currentSrc;
      if (paused || muted) {
        channel.priming = true;
        if (paused) audio.dataset.audioPriming = "true";
        channel.output.gain.value = 0;
      }
      audio.muted = false;
      if (placeholder) audio.src = silentAudio();
      // Both calls happen on this stack, not in a promise continuation.
      let played: Promise<void>;
      try { played = audio.play(); } catch (error) { played = Promise.reject(error); }
      channel.pending = new Promise<void>((resolve) => {
        let finished = false;
        const finish = (authorized: boolean) => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          channel.authorized = authorized;
          if (paused) {
            audio.pause();
            // Authorizing an already cued song must not consume its first samples.
            if (!placeholder && audio.currentTime !== position) {
              try { audio.currentTime = position; } catch { /* A failed source may no longer be seekable. */ }
            }
          }
          if (placeholder && audio.getAttribute("src") === activationAudio) {
            audio.removeAttribute("src"); audio.load();
          }
          channel.priming = false;
          audio.muted = muted;
          channel.output.gain.value = channel.volume;
          channel.pending = null; channel.cancel = null;
          resolve();
        };
        const timer = setTimeout(() => finish(false), 8000);
        channel.cancel = () => finish(false);
        void played.then(() => finish(true), () => finish(false));
      });
      return channel.pending;
    });
    void Promise.all([resumed, ...attempts.filter((_attempt, index) => !entries[index][1].optional)]).then(() => {
      this.changed(context.state === "running" && [...this.channels.values()].every(channel => channel.optional || channel.authorized));
    }, () => this.changed(false));
  }
}
