// The original's sound effects and tunes rendered to WAV files for the remake, each on its own: the original booted
// to its title (the sound driver started), its tune stopped, then for each effect a request written into a channel's
// record as the driver's request routine (F_3744) writes it, and the writes to Paula logged for a while and mixed
// through the kit's Paula model; for each tune, the music word set (as F_37C6 does). Each is mixed to a WAV in
// build/sound and encoded losslessly with the `flac` tool: the effects joined into data/sounds/effects.flac
// (SoundSheet), each tune its own tune-<n>.flac. Writes sounds.json too: each effect's length and priority, each tune's length, where it
// ends (where the next play of it, or the tune it goes on to, begins), that tune and its priority.
//
//   npx tsx tools/export/sounds.ts
import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { OriginalGame } from '../checks/OriginalGame.ts'
import { AudioLog } from '../../../../tools/amiga/tools/sound/AudioLog.ts'
import { PaulaMixer } from '../../../../tools/amiga/tools/sound/PaulaMixer.ts'
import { WavFile } from '../../../../tools/amiga/tools/sound/WavFile.ts'
import { SoundSheet } from './SoundSheet.ts'
import type { SoundsData } from '../../common/types.ts'

const root = OriginalGame.root
const out = path.join(root, 'data/sounds')
const work = path.join(root, 'build/sound')
fs.mkdirSync(out, { recursive: true })
fs.mkdirSync(work, { recursive: true })

// The driver's places (notes/program.md: the sound driver at $36CE-$3EA2)
const CHANNELS = 0x1fc4
const CHANNEL = 0x6c
const RTS = 0x395e
const EFFECTS = 0x1faa
const MUSIC = 0x1fbc
// Each channel's tune sequence routine ($4C of its record; $1010(a5) and on in the listing, a5 = $1000)
const TUNE_SEQUENCES = [0x2010, 0x207c, 0x20e8, 0x2154]
const EFFECT_SIZE = 0x30
const EFFECT_FRAMES = 250
const TUNE_FRAMES = 18000
const TUNES = 6
const TUNE_SIZE = 12
const TAIL = 100
// The effects table's records (from 107 on, the bytes are the driver's other data)
const EFFECT_COUNT = Number(process.argv[2] || 106)

const game = await new OriginalGame().start()
const long = (v: number): number[] => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]
const peekLong = async (a: number): Promise<number> => { const b = await game.peek(a, 4); return ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0 }
await game.send('run 900')
await game.send('click')
await game.send('run 300')
// The game's own requests (an effect, four effects, a tune) made to return at once: only ours reach the driver
for (const routine of [0x3744, 0x3778, 0x37c6]) await game.poke(routine, [0x4e, 0x75])

// Silence: every channel's routines sent to the driver's rts, its priority cleared
const silence = async (): Promise<void> => {
  for (const a of TUNE_SEQUENCES) await game.poke(a, long(RTS))
  await game.poke(0x1fbf, [0])
  for (let k = 0; k < 4; k++) {
    const c = CHANNELS + k * CHANNEL
    for (const o of [0x26, 0x34, 0x38, 0x3c, 0x4c]) await game.poke(c + o, long(RTS))
    await game.poke(c + 0x1a, long(0xffff))
    await game.poke(c + 0x22, long(0xffff))
  }
  await game.send('run 10')
}

const table = await peekLong(EFFECTS)
const render = async (name: string, frames: number, ask: () => Promise<unknown>): Promise<{ seconds: number, startFrame: number } | null> => {
  await silence()
  const log = path.join(work, name + '.log')
  await game.send('audio ' + log)
  const startFrame = Number((await game.send('run 1')).match(/frame (\d+)/)?.[1] || 0)
  await ask()
  await game.send('run ' + frames)
  await game.send('audio')
  const chip = await game.peek(0, 0x80000)
  const events = new AudioLog(fs.readFileSync(log, 'utf8')).events
  if (!events.length) return null
  const mixer = new PaulaMixer({ chip, mono: true, rate: 22050, channels: name.startsWith('effect') ? [0] : [0, 1, 2, 3] })
  const samples = mixer.mix(events, events[0][0], events[events.length - 1][0] + AudioLog.FRAME * 2)
  // Trailing silence trimmed
  let end = samples.length
  while (end > 0 && samples[end - 1] === 0) end--
  if (end === 0) return null
  const wav = path.join(work, name + '.wav')
  fs.writeFileSync(wav, WavFile.pcm16(samples.subarray(0, end), mixer.rate, 1))
  if (name.startsWith('tune')) execFileSync('flac', ['-s', '--best', '-f', wav, '-o', path.join(out, name + '.flac')])
  return { seconds: +(end / mixer.rate).toFixed(3), startFrame }
}

const index: SoundsData = { effects: {}, tunes: {} }
for (let n = 1; n <= EFFECT_COUNT; n++) {
  const entry = await game.peek(table + (n - 1) * EFFECT_SIZE, EFFECT_SIZE)
  const priority = entry[0x1e]
  const r = await render('effect-' + n, EFFECT_FRAMES, () => game.poke(CHANNELS + 0x1a, [0, priority, ((n - 1) * EFFECT_SIZE) >> 8, ((n - 1) * EFFECT_SIZE) & 255]))
  // Its place in effects.flac is given once they are joined (below)
  if (r) index.effects[n] = { seconds: r.seconds, priority } as SoundsData['effects'][string]
  console.log('effect', n, r ? r.seconds + ' s' : 'silent')
}
// A tune once through: the tune it goes on to cleared for the render (the entry's third byte), the frames counted
// until every channel's sequence has ended (the driver sends each to its rts), then a few more for the last notes
const tunes = await peekLong(0x1fa2)
for (let n = 1; n <= TUNES; n++) {
  const entry = tunes + (n - 1) * TUNE_SIZE
  const [priority, , next] = await game.peek(entry, 3)
  await game.poke(entry + 2, [0])
  let frames = 0
  const r = await render('tune-' + n, TAIL, async () => {
    // Playing while any channel's sequence runs (each ends at $FE alone, or all at $FF)
    const sequence = async (): Promise<number> => {
      for (const a of TUNE_SEQUENCES) if (await peekLong(a) !== RTS) return 0
      return RTS
    }
    await game.poke(MUSIC, [0, n])
    let waited = 0
    while (await sequence() === RTS && waited++ < 50) await game.send('run 1')
    for (frames = 0; frames < TUNE_FRAMES; frames++) {
      if (await sequence() === RTS) break
      await game.send('run 1')
    }
  })
  await game.poke(entry + 2, [next])
  if (r) index.tunes[n] = { seconds: r.seconds, loop: +(frames / 50).toFixed(3), next, priority }
  console.log('tune', n, r ? r.seconds + ' s, ends at ' + (frames / 50) + ' s, then ' + next : 'silent')
}
await game.stop()
// The effects in one file, each one's place in it
const effects = Object.keys(index.effects).map(Number).sort((a, b) => a - b)
const places = SoundSheet.join(effects.map((n) => ({ name: String(n), wav: path.join(work, `effect-${n}.wav`) })), path.join(out, 'effects.flac'), work)
for (const n of effects) Object.assign(index.effects[n], places[n])
fs.writeFileSync(path.join(root, 'data/sounds.json'), JSON.stringify(index, null, 1) + '\n')
