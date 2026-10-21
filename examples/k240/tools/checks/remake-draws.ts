// The remake's random draws, every one, day by day, beside the original's (original-draws.ts): the game started
// from the original's own random state where it lays the belt out (the scripted boot's f8 09 f6, or SEED), scenario
// 1, the player doing nothing but reading the messages; each draw logged with the day, the frame, n, the answer and
// the callers (the stack's Class.method names). Writes <out>/remake.json (the draws) and <out>/remake-days.json (each
// day's money). compare-draws.ts lines the two up.
//
// PLAY=<play.json> gives a play's orders on their days.
// INTERRUPTS=1 (with REPLAY) makes the screen wobble's draws where the original's interrupt made them.
//
//   npx tsx tools/checks/remake-draws.ts <out-dir> [days 120] [seed f809f6] [scenario 1]
import fs from 'fs'
import path from 'path'
import { GameData } from '../../common/GameData.ts'
import { K240Game } from '../../server/game/K240Game.ts'
import { Random } from '../../common/Random.ts'
import { World } from '../../server/game/World.ts'
import { Combat } from '../../server/game/Combat.ts'
import { PlayActions } from './PlayActions.ts'
import type { Play } from './PlayActions.ts'
import type { ReplayPass } from './compare-draws.ts'
import type { Ship } from '../../server/game/Ship.ts'

/** A draw of the remake's: the day, the date and frame, n, the answer, the state before, the callers. */
export interface RemakeDraw {
  day: number
  date: string
  frame: number
  n: number
  r: number
  state: string
  by: string[]
}

/** A day of the remake's: its date, the money, the first colony's numbers. */
interface RemakeDay {
  date: string
  day: number
  money: number
  colony: { population: number, crime: number, food: number, water: number, air: number } | null
}

const out = path.resolve(process.argv[2] || 'build/draws')
const days = Number(process.argv[3] || 120)
const seed = parseInt(process.argv[4] || 'f809f6', 16)
const scenario = Number(process.argv[5] || 1)
fs.mkdirSync(out, { recursive: true })
const data = GameData.read((f) => fs.readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'))

const game = new K240Game({ data, seed })
const joined = game.join('scripted')
if (!joined) throw new Error('the game took no player')
const player = joined
game.act(player, { type: 'scenario', scenario })

// Every draw logged from the start of the belt's layout
const draws: RemakeDraw[] = []
const callers = (): string[] => (new Error().stack || '').split('\n').slice(3, 9)
  .map((l) => (l.match(/at (?:new )?([\w.$<>]+)/) || [])[1])
  .filter((n): n is string => !!n && !n.startsWith('Array.') && !n.startsWith('Object.') && n !== 'file')
let world: World | null = null
// REPLAY=1: the world's passes and their quarter days, half days and new days come as the original's came
// (<out>/passes.json from compare-draws.ts), so the two can be compared without the original's varying pass rate;
// the screen's wobble after a warp comes on the original's frames, on its beat (<out>/beat.json)
if (process.env.REPLAY) {
  const passes: ReplayPass[] = JSON.parse(fs.readFileSync(path.join(out, 'passes.json'), 'utf8'))
  const beat: number = fs.existsSync(path.join(out, 'beat.json')) ? JSON.parse(fs.readFileSync(path.join(out, 'beat.json'), 'utf8')).wobbleBeat : 0
  let k = 0
  // The frames up to a point, each with its step of the screen's wobble when one is due
  const until = (world: World, frame: number): void => {
    world.wobbleBeat = beat
    if (!world.wobbling) world.frames = Math.max(world.frames, frame)
    while (world.frames < frame) {
      world.frames++
      world.shake()
    }
  }
  World.prototype.frame = function (this: World): void {
    if (this.stopped) return
    const p = passes[k++]
    if (!p) {
      this.over = 'replayed'
      return
    }
    until(this, p.frame)
    const steady = this.wobbling
    this.belt.turn()
    if (p.quarter) this.quarter(p.moves === undefined ? !!(p.half || p.day) : p.moves)
    if (p.half) {
      this.clock.frame = 50
      this.half()
    }
    if (p.day) {
      this.clock.frame = 0
      this.newDay()
    }
    // A warp's flash held the pass: the rest of it comes once the flash is over (a step of the wobble may come first)
    if (this.wobbling && !steady) until(this, this.wobbleFrom)
    if (this.space) this.space.pass(p.turn === undefined ? -1 : p.turn)
  }
}

// INTERRUPTS=1 (with REPLAY): the wobble's steps are made where the original's interrupt drew on the chain
// (<out>/interrupts.json), the machine's timing that put them between the game's own draws within a pass
const interruptList: [number, boolean][] | null = process.env.REPLAY && process.env.INTERRUPTS ? JSON.parse(fs.readFileSync(path.join(out, 'interrupts.json'), 'utf8')) : null
const interrupts = interruptList && new Set(interruptList.map(([i]) => i))
// Those that came before a target pick's move of the state (the pick is not a draw: it is caught apart)
const beforePick = interruptList && new Set<number>(interruptList.filter(([, nudged]) => !nudged).map(([i]) => i))
let interrupting = false
if (interrupts && beforePick) {
  World.prototype.shake = function (this: World): void {}
  const pick = Combat.prototype.pick
  Combat.prototype.pick = function (this: Combat, enemies: Ship[]): Ship | null {
    if (world) for (let k = world.wobbling; k > 0 && beforePick.has(draws.length); k--) world.wobbleStep()
    return pick.call(this, enemies)
  }
  const step = World.prototype.wobbleStep
  World.prototype.wobbleStep = function (this: World): void {
    interrupting = true
    step.call(this)
    interrupting = false
  }
}
// The generator is made inside begin(): its prototype's next is wrapped
const next = Random.prototype.next
Random.prototype.next = function (this: Random, n: number): number {
  if (interrupts && !interrupting && world) for (let k = world.wobbling; k > 0 && interrupts.has(draws.length); k--) world.wobbleStep()
  const state = this.bytes.map((b) => b.toString(16).padStart(2, '0')).join('')
  const r = next.call(this, n)
  const clock = world && world.clock
  draws.push({ day: clock ? clock.days : -1, date: clock ? clock.date : '', frame: clock ? clock.frame : 0, n, r, state, by: callers() })
  return r
}
game.act(player, { type: 'start' })
game.act(player, { type: 'play' })
if (!game.world) throw new Error('no mission began')
const w: World = world = game.world
// The player looks at the first asteroid, as the original's view does
game.act(player, { type: 'watch', slot: w.current })

const play: Play | null = process.env.PLAY ? JSON.parse(fs.readFileSync(process.env.PLAY, 'utf8')) : null
const actions = new PlayActions(play)
const corporation = w.corporation
if (!corporation) throw new Error('no corporation in the belt')
const record: RemakeDay[] = []
let lastDay = -1
const told: { day: number, date: string, text: number }[] = []
while (w.clock.days <= days && game.phase === 'playing') {
  while (corporation.messages.length) {
    const m = corporation.messages[0]
    told.push({ day: w.clock.days, date: w.clock.date, text: m.text })
    game.act(player, { type: 'read', id: m.id })
  }
  game.tick([])
  if (w.clock.days !== lastDay) {
    lastDay = w.clock.days
    actions.doIn(game, player, lastDay)
    const first = w.colonies[0]
    const colony = first ? { population: first.colony.population, crime: first.colony.crime, food: first.colony.food.stored, water: first.colony.water.stored, air: first.colony.air.stored } : null
    record.push({ date: w.clock.date, day: w.clock.day, money: corporation.money, colony })
  }
}
fs.writeFileSync(path.join(out, 'remake.json'), JSON.stringify(draws))
fs.writeFileSync(path.join(out, 'remake-days.json'), JSON.stringify(record))
fs.writeFileSync(path.join(out, 'remake-told.json'), JSON.stringify(told))
console.log(JSON.stringify({ draws: draws.length, days: record.length, last: record[record.length - 1] }))
