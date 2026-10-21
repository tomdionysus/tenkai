// Copy into data the pieces other tools leave in build/: the HUD graphics and fonts (from the UI work,
// build/ui/), the status, screen and game-over texts (messages.json), and the effects and tunes rendered from
// the original's sound driver (build/sound/, with sounds.json for the remake). The sounds are rendered as WAV and
// stored here as FLAC: lossless (the same samples, so the loop points stay exact) at about a third of the size.
// Needs the `flac` encoder.
//   npx tsx tools/remake_assets.ts
import fs from 'fs'
import { execFileSync } from 'child_process'
import type { EffectFile, MessagesData, SoundsData, TuneFile } from '../common/types.ts'

/** A text of build/ui/messages.json: as the original has it, and as read. */
interface UiText {
  raw: string
  text: string
}

/** build/ui/messages.json, from the UI work. */
interface UiMessages {
  status: { entries: UiText[] }
  words: { entries: UiText[] }
  gameOver: { entries: UiText[] }
  text: { entries: UiText[] }
}

/** An effect rendered from the original's sound driver (build/sound/sounds.json). */
interface RenderedEffect {
  id: number
  file: string
  channel?: number | string
  what?: string
  rate: number
  loop_start?: number | null
  loop_length?: number
}

/** build/sound/sounds.json */
interface RenderedSounds {
  effects: RenderedEffect[]
  tick_seconds: number
}

/** A tune rendered from the original's sound driver (build/sound/music/music.json). */
interface RenderedTune {
  tune: string
  file: string
  ends?: boolean
  first: number
  channel_ticks: number[]
}

const root = new URL('..', import.meta.url).pathname
const build = root + 'build/'
const out = root + 'data/'
const read = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8'))
const copy = (from: string, to: string) => fs.copyFileSync(build + from, out + to)
// A rendered sound as FLAC: returns the path under data/
const flac = (wav: string) => {
  const to = wav.replace(/\.wav$/, '.flac')
  execFileSync('flac', ['-s', '-8', '-f', '-o', out + to, build + wav])
  return to
}

for (const f of ['font-large.png', 'font-small.png', 'score-digits.png', 'status-leds.png', 'lifeforce-bg.png', 'scanner.png', 'slot-faces.png']) copy('ui/' + f, f)

// The other tools' output, as they write it
const m = read(build + 'ui/messages.json') as UiMessages
const words = m.words.entries.map((e) => e.text)
const messages: MessagesData = {
  status: m.status.entries.map((e) => e.raw),
  words,
  numbers: words.slice(37, 48),
  gameOver: m.gameOver.entries.map((e) => e.raw),
  text: m.text.entries.map((e) => e.raw)
}
fs.writeFileSync(out + 'messages.json', JSON.stringify(messages))

fs.mkdirSync(out + 'sound/effects', { recursive: true })
fs.mkdirSync(out + 'sound/music', { recursive: true })
const s = read(build + 'sound/sounds.json') as RenderedSounds
const music = read(build + 'sound/music/music.json') as RenderedTune[]
const effects: SoundsData['effects'] = {}
for (const e of s.effects) {
  const o: EffectFile = { file: flac('sound/' + e.file), channel: e.channel === undefined ? null : String(e.channel), what: e.what || '' }
  if (e.loop_start != null && e.loop_length) {
    o.loopStart = e.loop_start / e.rate
    o.loopEnd = (e.loop_start + e.loop_length) / e.rate
  }
  effects[e.id] = o
}
// The title tune (title file 3, played by the title program; tunes.title) loops every 3,680 of its ticks, and
// its tempo (14, added to an accumulator each frame) skips 14 frames in 256 (notes/sound.md)
const TEMPO: Record<string, number> = { title: 14 }
const tunes: SoundsData['tunes'] = {}
for (const t of music) {
  const o: TuneFile = { file: flac('sound/' + t.file), ends: !!t.ends }
  if (!t.ends) {
    const loopStart = t.first / 44100
    o.loopStart = loopStart
    o.loopEnd = loopStart + Math.max(...t.channel_ticks) * s.tick_seconds * 256 / (256 - (TEMPO[t.tune] || 0))
  }
  tunes[t.tune] = o
}
const sounds: SoundsData = { effects, tunes }
fs.writeFileSync(out + 'sounds.json', JSON.stringify(sounds))
console.log('copied the HUD, texts, %d effects and %d tunes into data', Object.keys(effects).length, Object.keys(tunes).length)
