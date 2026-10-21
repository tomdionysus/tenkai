// Copy into remake/data the pieces other tools leave in build/: the HUD graphics and fonts (from the UI work,
// build/ui/), the status, screen and game-over texts (messages.json), and the effects and tunes rendered from
// the original's sound driver (build/sound/, with sounds.json for the remake). The sounds are rendered as WAV and
// stored here as FLAC: lossless (the same samples, so the loop points stay exact) at about a third of the size.
// Needs the `flac` encoder.
//   node tools/remake_assets.mjs
import fs from 'fs'
import { execFileSync } from 'child_process'

const root = new URL('..', import.meta.url).pathname
const build = root + 'build/'
const out = root + 'remake/data/'
const copy = (from, to) => fs.copyFileSync(build + from, out + to)
// A rendered sound as FLAC: returns the path under remake/data/
const flac = (wav) => {
  const to = wav.replace(/\.wav$/, '.flac')
  execFileSync('flac', ['-s', '-8', '-f', '-o', out + to, build + wav])
  return to
}

for (const f of ['font-large.png', 'font-small.png', 'score-digits.png', 'status-leds.png', 'lifeforce-bg.png', 'scanner.png', 'slot-faces.png']) copy('ui/' + f, f)

const m = JSON.parse(fs.readFileSync(build + 'ui/messages.json'))
const words = m.words.entries.map((e) => e.text)
fs.writeFileSync(out + 'messages.json', JSON.stringify({
  status: m.status.entries.map((e) => e.raw),
  words,
  numbers: words.slice(37, 48),
  gameOver: m.gameOver.entries.map((e) => e.raw),
  text: m.text.entries.map((e) => e.raw)
}))

fs.mkdirSync(out + 'sound/effects', { recursive: true })
fs.mkdirSync(out + 'sound/music', { recursive: true })
const s = JSON.parse(fs.readFileSync(build + 'sound/sounds.json'))
const music = JSON.parse(fs.readFileSync(build + 'sound/music/music.json'))
const effects = {}
for (const e of s.effects) {
  const o = { file: flac('sound/' + e.file), channel: e.channel === undefined ? null : String(e.channel), what: e.what || '' }
  if (e.loop_start != null && e.loop_length) {
    o.loopStart = e.loop_start / e.rate
    o.loopEnd = (e.loop_start + e.loop_length) / e.rate
  }
  effects[e.id] = o
}
// The title tune (title file 3, played by the title program; tunes.title) loops every 3,680 of its ticks, and
// its tempo (14, added to an accumulator each frame) skips 14 frames in 256 (notes/sound.md)
const TEMPO = { title: 14 }
const tunes = {}
for (const t of music) {
  const o = { file: flac('sound/' + t.file), ends: !!t.ends }
  if (!t.ends) {
    o.loopStart = t.first / 44100
    o.loopEnd = o.loopStart + Math.max(...t.channel_ticks) * s.tick_seconds * 256 / (256 - (TEMPO[t.tune] || 0))
  }
  tunes[t.tune] = o
}
fs.writeFileSync(out + 'sounds.json', JSON.stringify({ effects, tunes }))
console.log('copied the HUD, texts, %d effects and %d tunes into remake/data', Object.keys(effects).length, Object.keys(tunes).length)
