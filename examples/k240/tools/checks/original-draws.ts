// The original's random draws, every one, day by day: the original booted (OriginalRun: the scripted boot, its
// language click moved by DELAY frames for another game) with every call of its generator logged by the kit's
// `calls` (the frame, the n asked for, the callers' return addresses from the stack, the generator's state before the
// draw), and with them the main loop's passes, the quarter days, half days and new days in those passes; then the
// days let run with the player doing nothing. Writes <out>/calls.txt (the emulator's log) and <out>/days.json (each
// day's date, money and frame). compare-draws.ts reads them.
//
// PLAY=<play.json> does a play's actions on their days (OriginalPlayer).
//
//   npx tsx tools/checks/original-draws.ts <out-dir> [days 120] [delay 0]
import fs from 'fs'
import path from 'path'
import { OriginalRun } from './OriginalRun.ts'
import { OriginalPlayer } from './OriginalPlayer.ts'
import { PlayActions } from './PlayActions.ts'
import type { Play } from './PlayActions.ts'
import type { RulesData } from '../../common/types.ts'

const out = path.resolve(process.argv[2] || 'build/draws')
const days = Number(process.argv[3] || 120)
const delay = Number(process.argv[4] || 0)
fs.mkdirSync(out, { recursive: true })

const RANDOM = 0xc095b4
const NEW_DATE = 0xc1c8c0
// A pass that does the game's work (the main loop's call past its early way out)
const PASS = 0xc1c4fa
// Inside the pass: the quarter day's work done, the half day's begun
const QUARTER = 0xc1c54c
const HALF = 0xc1c57c
// The ships over the other asteroids seen to (d0 the turn of slots, 0-3)
const OTHERS = 0xc15532
// A ship's script stepped (a6 the ship)
const SCRIPT = 0xc165ae
// A ship's small step over a surface (a6 the ship)
const STEP = 0xc166fc
const STATE = 0xc09604
// SEED=<hex> puts that state in where the belt is laid out
const run = new OriginalRun({ delay, seed: process.env.SEED ? parseInt(process.env.SEED, 16) : null, stalled: path.join(out, 'stalled.png') })
await run.boot([`calls ${[RANDOM, NEW_DATE, PASS, QUARTER, HALF, OTHERS, SCRIPT, STEP].map((a) => a.toString(16)).join(',')} ${path.join(out, 'calls.txt')} 8 ${STATE.toString(16)}`])

const actions = new PlayActions(process.env.PLAY ? JSON.parse(fs.readFileSync(process.env.PLAY, 'utf8')) as Play : null)
// rules.json: the game's own export
const player = new OriginalPlayer(run, (JSON.parse(fs.readFileSync(new URL('../../data/rules.json', import.meta.url), 'utf8')) as RulesData).quickKeys)
const record: { year: number, day: number, money: number, frame: number }[] = []
const result = await run.play(days, async ({ day, frame }) => {
  const year = (await run.peek(OriginalRun.YEAR, 2)).readUInt16BE(0)
  const money = (await run.peek(OriginalRun.MONEY, 4)).readInt32BE(0)
  record.push({ year, day, money, frame })
  fs.writeFileSync(path.join(out, 'days.json'), JSON.stringify(record))
  for (const a of actions.due((year - 380) * 99 + day - 1)) await player.act(a)
})
await run.send('calls')
console.log(JSON.stringify(Object.assign(result, { last: record[record.length - 1] })))
await run.stop()
