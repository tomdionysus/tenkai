// For checking the game's sound: the scripts build and the game given a play's input, the sound events each
// raises (effects, the hum, the volume's fades, silences) compared by when they come: each event placed by how many
// reads of the stick had been made when it was raised (the two games' loops read at other points of a tick), the
// each event matched to an equal one of the other game at most a read apart or in the same tick (each game's loop
// reads at its own point of a tick; the game's ticks counted without those the transfer game waits to pace its
// choosing as the original's, which the scripts build does not). The tune playing is compared at every read. The
// first difference is reported (the game's are the first player's).
//
//   npx tsx tools/checks/sounds.ts <play> [to]
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './OriginalGame.ts'
import { ScriptedStick } from './ScriptedStick.ts'
import { Names } from '../../common/Names.ts'
import { GameData } from '../../common/GameData.ts'
import { ScriptsBuild } from './ScriptsBuild.ts'
import { ClearedShip } from './ClearedShip.ts'
import { Voyage } from '../../server/game/Voyage.ts'
import { TransferGame } from '../../server/game/TransferGame.ts'
import type { NamesData, StartState } from '../../common/types.ts'
import type { Turns } from '../../server/game/types.ts'
import type { CheckedEvent, CheckedGame, Play } from './types.ts'
import type { ScriptsGame } from './ScriptsBuild.ts'

/** An event as the check keeps it: its name and data, and its tick. */
interface Heard {
  e: string
  t: number
}

const root = OriginalGame.root
const scripts = await ScriptsBuild.load()
const read = (file: string): string => fs.readFileSync(path.join(root, 'data', file), 'utf8')
// The data files, as the exporters wrote them
const names = new Names(JSON.parse(read('names.json')) as NamesData)
const data = GameData.read(read)
const state = JSON.parse(read('start.json')) as StartState
const [name = 'start', toArg] = process.argv.slice(2)
const play = JSON.parse(fs.readFileSync(path.join(root, 'tools/checks/plays', name + '.json'), 'utf8')) as Play
await ClearedShip.apply(play, scripts)
const to = toArg !== undefined ? Number(toArg) : Math.max(...play.checkpoints)
const SOUNDS = ['sound', 'hum', 'volume', 'silence']

// The tick each game is in, less the ticks the game waits to pace the transfer game's choosing (a choosing
// cycle's yields after its first)
const clock = { tick: 0, paced: 0 }
const choosing = TransferGame.prototype.choosingCycle
TransferGame.prototype.choosingCycle = function * (this: TransferGame): Turns {
  let first = true
  for (const step of choosing.call(this)) {
    if (!first) clock.paced++
    first = false
    yield step
  }
}
// An array whose pushes are stamped with the reads made by then, and the tick
const stamped = <T extends CheckedEvent>(stick: ScriptedStick, list: T[]): T[] => {
  const push = list.push.bind(list)
  list.push = (...items) => push(...items.map((e) => Object.assign({ reads: stick.reads, tick: clock.tick }, e)))
  return list
}

// A game's sound: by reads, the events raised (sorted) and the tune at that read
const sounds = <G extends CheckedGame>(make: (stick: ScriptedStick) => G, collector: (game: G, stick: ScriptedStick) => void): { events: Map<number, Heard[]>, tunes: Map<number, number> } => {
  clock.paced = 0
  const events = new Map<number, Heard[]>()
  const tunes = new Map<number, number>()
  // Made below, before its first read
  let game = null as unknown as G
  const reads = Array.from({ length: to + 1 }, (_, i) => i)
  const stick = new ScriptedStick(Object.assign({}, play, { checkpoints: reads }), (r) => { tunes.set(r, game.viewOf({ number: 1 }, game.snapshot()).tune) })
  game = make(stick)
  collector(game, stick)
  for (let t = 0; t < 90000 && stick.reads <= to; t++) {
    clock.tick = t - clock.paced
    stick.tick()
    for (const e of game.tick([{ player: 1, keys: stick.keys }])) {
      if (!SOUNDS.includes(e.name) || (e.to && e.to.player !== 1)) continue
      const r = e.reads === undefined ? stick.reads : e.reads
      if (!events.has(r)) events.set(r, [])
      ;(events.get(r) as Heard[]).push({ e: e.name + ' ' + JSON.stringify(e.data), t: e.tick === undefined ? clock.tick : e.tick })
    }
  }
  return { events, tunes }
}
// The scripts build's cues, stamped as they are raised (its list is made afresh each tick)
const want = sounds((stick) => scripts.make(stick, play.start), (game: ScriptsGame, stick) => {
  let cues: CheckedEvent[] = []
  Object.defineProperty(game, 'cues', { get: () => cues, set: (v: CheckedEvent[]) => { cues = stamped(stick, v) } })
})
// The game's, each player's sound stamped likewise
const got = sounds((stick) => new Voyage({ state: Object.assign({}, state, play.start), data, names, stick }), (game: Voyage, stick) => {
  for (const v of game.voyagers) {
    const s = v.sounds
    let list = stamped<CheckedEvent>(stick, [])
    Object.defineProperty(s, 'events', { get: () => list, set: (v: CheckedEvent[]) => { list = stamped(stick, v) } })
  }
})
// Each event of one game matched to an equal event of the other at most a read apart
const flat = (events: Map<number, Heard[]>): { r: number, e: string, t: number, matched: boolean }[] => [...events.keys()].sort((a, b) => a - b).flatMap((r) => (events.get(r) as Heard[]).map(({ e, t }) => ({ r, e, t, matched: false })))
const w = flat(want.events)
const g = flat(got.events)
let from = 0
for (const a of w) {
  while (from < g.length && g[from].matched) from++
  const b = g.slice(from).find((x) => !x.matched && x.e === a.e && (Math.abs(x.r - a.r) <= 1 || x.t === a.t))
  if (b) { a.matched = b.matched = true; continue }
  if (process.env.AROUND) for (const x of w) if (Math.abs(x.r - a.r) <= 6) console.log('   scripts', x.r, x.e)
  if (process.env.AROUND) for (const x of g) if (Math.abs(x.r - a.r) <= 6) console.log('   new    ', x.r, x.e)
  console.log(`read ${a.r}: the scripts build's ${a.e} has no match in the game`)
  console.log('  new near it: ' + g.filter((x) => Math.abs(x.r - a.r) <= 2).map((x) => x.r + ' ' + x.e).join(', '))
  process.exit(1)
}
const extra = g.find((x) => !x.matched)
if (extra) {
  console.log(`read ${extra.r}: the game's ${extra.e} has no match in the scripts build`)
  console.log('  scripts near it: ' + w.filter((x) => Math.abs(x.r - extra.r) <= 2).map((x) => x.r + ' ' + x.e).join(', '))
  process.exit(1)
}
for (let r = 0; r <= to; r++) {
  if (want.tunes.get(r) === got.tunes.get(r)) continue
  console.log(`read ${r}: the tune differs: scripts ${want.tunes.get(r)}, new ${got.tunes.get(r)}`)
  process.exit(1)
}
console.log(`${name}: the same sound to read ${to}`)
