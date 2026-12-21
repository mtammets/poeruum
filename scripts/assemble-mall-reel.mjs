// Deliver a silent MP4; no sound is generated, copied, or muxed.
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { REEL } from './visuals/mall-reel.mjs'

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)))
const out = path.join(root, REEL.output)
await mkdir(out, { recursive: true })
if (REEL.audio !== false) throw Error('This export must remain silent')
const output = path.join(out, 'poeruum-kaubamaja-instagram.mp4')
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', path.join(out, 'poeruum-kaubamaja-picture.mp4'),
  '-map', '0:v:0', '-c:v', 'copy', '-an', '-movflags', '+faststart', '-map_metadata', '-1',
  '-metadata', `title=${REEL.title}`, '-metadata', 'comment=Original Poeruum scene. Silent portrait film.', output], { stdio: 'inherit' })
const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', output], { encoding: 'utf8' }))
const video = probe.streams.find(stream => stream.codec_type === 'video')
const audio = probe.streams.filter(stream => stream.codec_type === 'audio')
if (!video || video.width !== REEL.width || video.height !== REEL.height || video.avg_frame_rate !== `${REEL.fps}/1`
  || Number(video.nb_read_frames) !== REEL.seconds * REEL.fps || audio.length || Math.abs(Number(probe.format.duration) - REEL.seconds) > .01)
  throw Error('Final export does not match the silent delivery specification')
execFileSync('ffmpeg', ['-v', 'error', '-i', output, '-f', 'null', '-'], { stdio: 'inherit' })
await writeFile(path.join(out, 'delivery-report.json'), JSON.stringify({ passed: true, seconds: Number(probe.format.duration),
  width: video.width, height: video.height, fps: video.avg_frame_rate, frames: Number(video.nb_read_frames),
  videoCodec: video.codec_name, pixelFormat: video.pix_fmt, audioStreams: audio.length,
  bytes: (await stat(output)).size, probe }, null, 2))
await writeFile(path.join(out, 'instagram-tekst.txt'), 'Poeruum KAUBAMAJA\nkaubamaja.poeruum.ee\n')
await writeFile(path.join(out, 'vaata-videot.html'), `<!doctype html><html lang="et"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Poeruum · Kaubamaja</title><style>body{margin:0;padding:32px;background:#f4f2e9;color:#173c2c;font:16px/1.6 system-ui}main{max-width:980px;margin:auto;display:flex;gap:40px;align-items:center}video{width:min(440px,100%);max-height:85vh}a{color:inherit}@media(max-width:720px){main{flex-direction:column;align-items:flex-start}}</style><main><video controls playsinline preload="metadata" poster="poeruum-kaubamaja-cover.png" src="poeruum-kaubamaja-instagram.mp4"></video><div><h1>Poeruumi kaubamaja</h1><p>${REEL.seconds} s · 1080 × 1920 · helita</p><p><a download href="poeruum-kaubamaja-instagram.mp4">Laadi video alla</a></p><p><a download href="poeruum-kaubamaja-cover.png">Kaanepilt</a></p></div></main></html>`)
console.log(`Verified silent video: ${output}`)
