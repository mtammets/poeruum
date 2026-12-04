import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Original Christmas miniature. All authoring happens locally: no service,
// downloaded recording or runtime MIDI synthesizer is involved.
const bpm = 132, beat = 60 / bpm, duration = 128 * beat
const output = fileURLToPath(new URL('../output/christmas/', import.meta.url))
const destination = fileURLToPath(new URL('../public/audio/christmas/', import.meta.url))
mkdirSync(output, { recursive: true })
mkdirSync(destination, { recursive: true })
const instruments = [
  { program: 32, gain: -9, pan: 0, percussion: false }, // Upright bass
  { program: 45, gain: -10, pan: -18, percussion: false }, // Pizzicato strings
  { program: 8, gain: -8, pan: 12, percussion: false }, // Celesta
  { program: 71, gain: -15, pan: -12, percussion: false }, // Clarinet answers
  { program: 48, gain: -23, pan: 0, percussion: false }, // Soft string cushion
  { program: 0, gain: -21, pan: 8, percussion: true }, // Tambourine and triangle
  { program: 46, gain: -17, pan: 24, percussion: false }, // Little harp flourishes
]
const notes = []
let seed = 12052026
function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
function note(track, pitch, at, length = .3, velocity = 75) {
  const swing = Math.abs(at % 1 - .5) < .001 ? .035 : 0
  notes.push({ track, pitch, start: (at + swing) * beat, duration: length * beat,
    velocity: Math.max(1, Math.min(127, Math.round(velocity + (random() - .5) * 5))) })
}
const harmony = {
  G: { chord: [55, 59, 62, 67], bass: 43 },
  C: { chord: [55, 60, 64, 67], bass: 48 },
  D: { chord: [57, 62, 66, 69], bass: 50 },
  Em: { chord: [55, 59, 64, 67], bass: 40 },
  Am: { chord: [57, 60, 64, 69], bass: 45 },
  Bm: { chord: [54, 59, 62, 66], bass: 47 },
}
const progression = 'G G C D Em Am D G G Bm C D Em C Am D C G Am D Bm Em Am D G G C D Em Am D G'.split(' ')
// [Beat in bar, MIDI pitch, duration in beats]. This is a new melody, not a
// quotation of a carol. The middle section lets the woodwinds answer the bells.
const theme = [
  [[0, 71, .5], [.75, 74, .25], [1, 79, .65], [2, 78, .4], [2.5, 76, .4], [3, 74, .8]],
  [[0, 71, .65], [1, 69, .35], [1.5, 67, .4], [2, 74, .8], [3.25, 71, .4]],
  [[0, 72, .5], [.75, 76, .25], [1, 79, .65], [2, 81, .5], [3, 79, .6]],
  [[0, 78, .4], [.5, 76, .4], [1, 74, .7], [2, 69, .5], [3, 78, .65]],
  [[0, 79, .65], [1, 78, .35], [1.5, 76, .4], [2, 71, .5], [3, 74, .65]],
  [[0, 76, .4], [.5, 74, .4], [1, 72, .6], [2, 69, .5], [3, 72, .6]],
  [[0, 74, .35], [.5, 76, .35], [1, 78, .4], [2, 81, .6], [3, 78, .4], [3.5, 74, .25]],
  [[0, 79, 1.3], [2, 74, .5], [3, 71, .6]],
]
const bridge = [
  [[0, 76, .8], [1.5, 79, .4], [2, 72, .8], [3.25, 74, .4]],
  [[0, 74, .8], [1.5, 71, .4], [2, 67, 1.2]],
  [[0, 69, .5], [1, 72, .5], [2, 76, .8], [3.25, 79, .4]],
  [[0, 78, 1.2], [1.5, 74, .4], [2.5, 69, .4], [3, 74, .7]],
  [[0, 74, .8], [1, 78, .5], [2, 71, 1.2]],
  [[0, 76, .8], [1.5, 79, .4], [2, 83, .8], [3.25, 79, .4]],
  [[0, 81, .7], [1, 79, .4], [1.5, 76, .4], [2, 72, .8], [3, 69, .6]],
  [[0, 74, .5], [1, 78, .5], [2, 81, .7], [3, 78, .5], [3.5, 74, .3]],
]
for (let bar = 0; bar < 32; bar++) {
  const start = bar * 4, h = harmony[progression[bar]]
  const middle = bar >= 16 && bar < 24
  note(0, h.bass, start, 1.1, 78)
  note(0, h.bass + 7, start + 2, .95, 70)
  if (bar % 4 === 3) note(0, h.bass + 12, start + 3.5, .3, 55)
  for (const offset of [.5, 1.5, 2.5, 3.5]) {
    h.chord.slice(0, 3).forEach(pitch => note(1, pitch, start + offset, .23, middle ? 57 : 68))
  }
  h.chord.slice(1).forEach(pitch => note(4, pitch, start, 3.85, 48))
  for (let eighth = 0; eighth < 8; eighth++) {
    note(5, 54, start + eighth * .5, .12, eighth % 2 ? 40 : 28)
  }
  note(5, 37, start + 1, .1, 27)
  note(5, 37, start + 3, .1, 24)
  if (bar % 4 === 0) note(5, 81, start, .7, 42)

  const phrase = middle ? bridge[bar - 16] : theme[bar % 8]
  phrase.forEach(([offset, pitch, length], i) => {
    // The second eight bars develop the tune over a different progression.
    if (bar === 9 && pitch === 67) pitch = 66
    if (bar === 15 && pitch === 79) pitch = 78
    note(middle ? 3 : 2, pitch, start + offset, length, i === 0 ? 83 : 74)
    if (bar >= 24 && i === 0) note(6, pitch - 12, start + offset, .8, 63)
  })
  if (bar % 4 === 1 && !middle) {
    h.chord.slice(1).forEach((pitch, i) => note(3, pitch + 12, start + 2.75 + i * .35, .25, 57))
  }
  if (middle && bar % 2 === 1) {
    note(2, h.chord[2] + 12, start + 3, .35, 57)
    note(2, h.chord[3] + 12, start + 3.5, .35, 53)
  }
  if (bar % 8 === 7) {
    h.chord.forEach((pitch, i) => note(6, pitch + 12, start + 2.5 + i * .33, .6, 62))
  }
}

const score = `${output}music-score.json`, render = `${output}music-render.caf`
writeFileSync(score, JSON.stringify({ duration, instruments, notes }))
execFileSync('swift', [fileURLToPath(new URL('./render-flight-score.swift', import.meta.url)), score, render], { stdio: 'inherit' })
const frames = Math.round(duration * 32000), file = `${destination}christmas-village.mp3`
// Export the settled middle pass, including the previous cycle's reverb tail.
execFileSync('ffmpeg', ['-v', 'error', '-i', render,
  '-af', `atrim=start_sample=${frames}:end_sample=${frames * 2},asetpts=PTS-STARTPTS,highpass=f=50,lowpass=f=12500,loudnorm=I=-19:TP=-2:LRA=7`,
  '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', '96k', '-write_xing', '1',
  '-metadata', 'title=Kingiküla kuljused', '-metadata', 'comment=Original Christmas instrumental, 132 BPM. Composed and rendered locally; no external music recordings.', '-y', file])
writeFileSync(`${output}music-render.json`, JSON.stringify({ bpm, duration: frames / 32000, sampleRate: 32000,
  channels: 2, bytes: statSync(file).size, notes: notes.length, instruments }, null, 2))
console.log(`Created ${(frames / 32000).toFixed(2)}s original Christmas loop: ${file}`)
