// Makes a play that travels: the game (server/game) driven from the title, its droid walked along the shortest
// way over the deck's cells to a lift that goes to the next deck of a route, the lift ridden there, and so on; on the
// route's last deck it hunts robots (as hunt.ts does), takes them over (its probe put on the nearest it can see, the
// transfer game played to win: a pulser on the free row worth most), hides (walks to the place it can reach farthest
// from the robots' waypoints and stays there), walks to the nearest transmit pad and holds fire still there (to leave
// a cleared ship) or stands still. The input is written read by read as
// tools/checks/plays/<name>.json, with a checkpoint every 50 reads, and is then checked like any other play
// (versus.ts against the scripts build, plays.ts against the original).
//
//   npx tsx tools/checks/explore.ts <name> <route, e.g. 4,5 or - for none> [reads 3000] [then: hunt, take, hide, transmit or stand] [press 40]
//   SIDE=<-1 or 1> ...   the side of the transfer game taken (default left)
//   LIFT=<n> ...   where more than one lift goes to the next deck, the nth (from 0)
//   CLEARED=1 ...  the ship's robots counted as none (see ClearedShip), and the play says so
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './OriginalGame.ts'
import { Names } from '../../common/Names.ts'
import { GameData } from '../../common/GameData.ts'
import { Voyage } from '../../server/game/Voyage.ts'
import { LEFT, RIGHT, ROW } from '../../common/TransferBoard.ts'
import { ClearedShip } from './ClearedShip.ts'
import type { NamesData, StartState } from '../../common/types.ts'
import type { StickInput } from '../../server/game/Stick.ts'
import type { Witness, WitnessThing } from '../../server/game/Voyage.ts'
import type { Deck } from '../../server/game/Deck.ts'
import type { Droid } from '../../server/game/Droid.ts'
import type { Play } from './types.ts'
import type { TransferGame } from '../../server/game/TransferGame.ts'

/** A cell of the deck: its column and row. */
interface Cell {
  c: number
  r: number
}

/** A lift stop: its place, its lift, deck, row and column, its number in the list. */
interface Stop {
  at: number
  lift: number
  deck: number
  row: number
  column: number
  k: number
}

/** What the stick gives: x, y and fire. */
type Held = Required<StickInput>

const [name, routeArg, readsArg = '3000', then = 'stand', pressArg = '40'] = process.argv.slice(2)
if (!name || !routeArg) throw new Error('usage: explore.ts <name> <route> [reads] [hunt|stand] [press]')
const route = routeArg === '-' ? [] : routeArg.split(',').map(Number)
const reads = Number(readsArg)
const press = Number(pressArg)
const root = OriginalGame.root
const read = (file: string): string => fs.readFileSync(path.join(root, 'data', file), 'utf8')
const names = new Names(JSON.parse(read('names.json')) as NamesData)
const data = GameData.read(read)
const state = JSON.parse(read('start.json')) as StartState
const cleared = !!process.env.CLEARED
await ClearedShip.apply({ cleared })

const COLUMNS = 40
const ROWS = 0xc0
const WALL = 0x4000
const STILL: Held = { x: 0, y: 0, fire: false }
const BOARDING = 15 // reads of fire held still on the lift, for transfer mode (the lift then takes the droid)
const RIDE_WAIT = 40 // reads from the ride's start to the first press, and between presses
const STUCK = 25 // reads without moving before the cell ahead is taken as blocked
const LOOK_AHEAD = 6 // passes ahead the droid is steered from, coming to the lift
const AIM_CELLS = 3 // cells along its way it is steered toward

const inputs: Held[] = []
// Made below, before its first read
let game = null as unknown as Voyage
let leg = 0
let phase = 'walk'
let count = 0
let last: { x: number, y: number } | null = null
let still = 0
const blocked = new Set<number>()

const stick = {
  read (): Held {
    const n = inputs.length
    let input: Held = { x: 0, y: 0, fire: n >= press && n < press + 3 }
    if (n >= press + 3) input = leg < route.length ? travel(game.witness()) : ending(game.witness())
    inputs.push(input)
    return input
  }
}

// The lift stops: { at, lift, deck, row, column } each, in the list's order
function stops (): Stop[] {
  const s = game.ship.stops
  const out: Stop[] = []
  for (let k = 0; k < s.count; k++) {
    const at = s.at + k * 4
    out.push({ at, lift: s.lift(at), deck: s.deck(at), row: s.row(at), column: s.column(at), k })
  }
  return out
}

// The stop on this deck of a lift that also stops at the goal, and which way the goal is from it (-1 up the list)
// (LIFT=<n> picks the nth such lift, from 0)
function liftToward (deck: number, goal: number): { here: Stop, way: number } {
  const all = stops()
  const ways: { here: Stop, way: number }[] = []
  for (const here of all) {
    if (here.lift === 0 || here.deck !== deck) continue
    const there = all.find((s) => s.lift === here.lift && s.deck === goal)
    if (there) ways.push({ here, way: Math.sign(there.k - here.k) })
  }
  if (!ways.length) throw new Error(`no lift from deck ${deck} to deck ${goal}`)
  return ways[Math.min(ways.length - 1, Number(process.env.LIFT || 0))]
}

// The droid's next cell toward a goal cell: the shortest way over the deck's cells (a 2 by 2 cell droid, walls only;
// doors open as it comes), corners not cut
// The player's deck, while its droid is on it
const onDeck = (): Deck => game.first.deck as Deck
// The deck's `droid`, as the steering reads it (a Deck keeps its droids in `droids` and has no `droid`: reading its
// velocity throws)
const droidOf = (): Droid => (onDeck() as unknown as { droid: Droid }).droid

function nextCell (from: Cell, to: Cell): Cell | null {
  const map = onDeck().map
  const open = (c: number, r: number): boolean => {
    if (c < 0 || r < 0 || c + 1 >= COLUMNS || r + 1 >= ROWS) return false
    for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const cell = (r + dr) * COLUMNS + c + dc
      if (map.tiles[cell] & WALL || blocked.has(cell)) return false
    }
    return true
  }
  const key = (c: number, r: number): number => r * COLUMNS + c
  const back = new Map<number, Cell | null>([[key(to.c, to.r), null]])
  const queue = [to]
  // Searched from the goal, so each cell knows its next step toward it
  while (queue.length) {
    const { c, r } = queue.shift() as Cell
    if (c === from.c && r === from.r) break
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nc = c + dc
      const nr = r + dr
      if (back.has(key(nc, nr)) || !open(nc, nr)) continue
      if (dc && dr && (!open(c + dc, r) || !open(c, r + dr))) continue
      back.set(key(nc, nr), { c, r })
      queue.push({ c: nc, r: nr })
    }
  }
  // The way from here, a few cells along (fewer at the goal)
  let step = back.get(key(from.c, from.r)) || null
  for (let i = 1; i < AIM_CELLS && step; i++) {
    const further = back.get(key(step.c, step.r))
    if (!further) break
    step = further
  }
  return step
}

function travel (w: Witness): Held {
  const goal = route[leg]
  if (!w.droid || onDeck().things.aside) {
    // Off the deck (its things set aside): riding the lift, pressing toward the goal, fire there
    if (phase !== 'ride') { phase = 'ride'; count = 0 }
    count++
    if (count <= RIDE_WAIT) return STILL
    const at = (count - RIDE_WAIT - 1) % (RIDE_WAIT / 2)
    if (w.player.deck === goal) return { x: 0, y: 0, fire: at < 3 }
    return at < 2 ? { x: 0, y: phase === 'ride' ? lastWay : 0, fire: false } : STILL
  }
  if (w.player.deck === goal) {
    leg++
    phase = 'walk'
    return STILL
  }
  const { here, way } = liftToward(w.player.deck, goal)
  lastWay = way
  const tx = here.column << 3
  const ty = here.row << 3
  if (phase === 'board') {
    count++
    if (count <= BOARDING) return { x: 0, y: 0, fire: true }
    // The lift did not take it: walk on and try again
    if (count > BOARDING + RIDE_WAIT) phase = 'walk'
    return STILL
  }
  const dx = tx - w.droid.x
  const dy = ty - w.droid.y
  const at = { c: w.droid.x >> 3, r: w.droid.y >> 3 }
  const moved = !last || last.x !== w.droid.x || last.y !== w.droid.y
  still = moved ? 0 : still + 1
  last = { x: w.droid.x, y: w.droid.y }
  // On the lift: settled there first, then fire held still
  if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) {
    if (!moved) {
      phase = 'board'
      count = 0
    }
    return STILL
  }
  const step = nextCell(at, { c: here.column, r: here.row })
  // Stuck against something the map does not show (furniture): the cell ahead taken as blocked
  if (still > STUCK && step) {
    blocked.add(step.r * COLUMNS + step.c + 1)
    still = 0
  }
  if (!step) return { x: steerAxis(dx, droidOf().vx), y: steerAxis(dy, droidOf().vy), fire: false }
  // Steered by where it will be a few passes on (it keeps moving), firing as it goes while a robot is seen (fire
  // held while moving shoots)
  const final = step.c === here.column && step.r === here.row
  const x = steerAxis((step.c << 3) - w.droid.x, final ? droidOf().vx : 0)
  const y = steerAxis((step.r << 3) - w.droid.y, final ? droidOf().vy : 0)
  return { x, y, fire: (x !== 0 || y !== 0) && w.robots.some((r) => !r.hidden) }
}
let lastWay = 0

// One axis of the stick: toward a point from where the droid will be, moving at `v` (16.16 a pass)
function steerAxis (d: number, v: number): number {
  const ahead = d - (v / 65536) * LOOK_AHEAD
  return Math.abs(ahead) > 1 ? Math.sign(ahead) : 0
}

// On the route's last deck
function ending (w: Witness): Held {
  switch (then) {
    case 'hunt': return hunt(w)
    case 'take': return take(w)
    case 'hide': return hide(w)
    case 'transmit': return transmit(w)
    default: return STILL
  }
}

// To the place it can reach farthest from any waypoint (the robots walk between them), then still
let hideAt: Cell | null = null
function hide (w: Witness): Held {
  if (!w.droid || onDeck().things.aside) return STILL
  if (!hideAt) hideAt = farthest({ c: w.droid.x >> 3, r: w.droid.y >> 3 })
  const dx = (hideAt.c << 3) - w.droid.x
  const dy = (hideAt.r << 3) - w.droid.y
  if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) return STILL
  const step = nextCell({ c: w.droid.x >> 3, r: w.droid.y >> 3 }, hideAt)
  if (!step) return STILL
  const final = step.c === hideAt.c && step.r === hideAt.r
  return { x: steerAxis((step.c << 3) - w.droid.x, final ? droidOf().vx : 0), y: steerAxis((step.r << 3) - w.droid.y, final ? droidOf().vy : 0), fire: false }
}

// To the nearest transmit pad listed on the deck, then fire held still there
const TRANSMIT_PAD = 20 // its listed type
let padAt: Cell | null = null
function transmit (w: Witness): Held {
  if (!w.droid || onDeck().things.aside) return STILL
  if (!padAt) {
    const listings = game.ship.listings
    const pads = [...listings.entries(game.ship.record!.decks[w.player.deck].listed)].filter((at) => !listings.robot(at) && listings.type(at) === TRANSMIT_PAD).map((at) => ({ c: listings.column(at), r: listings.row(at) }))
    if (!pads.length) throw new Error(`no transmit pad on deck ${w.player.deck}`)
    const droid = w.droid
    const d = (p: Cell): number => Math.hypot((p.c << 3) - droid.x, (p.r << 3) - droid.y)
    padAt = pads.reduce((a, b) => (d(b) < d(a) ? b : a))
  }
  const dx = (padAt.c << 3) - w.droid.x
  const dy = (padAt.r << 3) - w.droid.y
  if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) return { x: 0, y: 0, fire: true }
  const step = nextCell({ c: w.droid.x >> 3, r: w.droid.y >> 3 }, padAt)
  if (!step) return { x: steerAxis(dx, droidOf().vx), y: steerAxis(dy, droidOf().vy), fire: false }
  const final = step.c === padAt.c && step.r === padAt.r
  return { x: steerAxis((step.c << 3) - w.droid.x, final ? droidOf().vx : 0), y: steerAxis((step.r << 3) - w.droid.y, final ? droidOf().vy : 0), fire: false }
}

// Of the cells the droid can reach from one, the one farthest from every waypoint
function farthest (from: Cell): Cell {
  const map = onDeck().map
  const list = onDeck().waypoints
  const points: Cell[] = []
  for (let at = 0; at < list.count * 8; at += 8) points.push({ c: list.x(at) >> 3, r: list.y(at) >> 3 })
  const open = (c: number, r: number): boolean => {
    if (c < 0 || r < 0 || c + 1 >= COLUMNS || r + 1 >= ROWS) return false
    for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (map.tiles[(r + dr) * COLUMNS + c + dc] & WALL) return false
    return true
  }
  const seen = new Set([from.r * COLUMNS + from.c])
  const queue = [from]
  let best = from
  let most = -1
  while (queue.length) {
    const cell = queue.shift() as Cell
    const near = Math.min(...points.map((p) => Math.hypot(p.c - cell.c, p.r - cell.r)))
    if (near > most) { most = near; best = cell }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = cell.c + dc
      const r = cell.r + dr
      if (seen.has(r * COLUMNS + c) || !open(c, r)) continue
      seen.add(r * COLUMNS + c)
      queue.push({ c, r })
    }
  }
  return best
}

// Toward the nearest robot it can see; close to it, fire held still (the probe put out); in the transfer game, playing
// to win
const SIDE = Number(process.env.SIDE || -1)
const FREE = 4 // a free row's first cell
const ROWS_PLAYED = 14
const VALUE_DEPTH = 13
function take (w: Witness): Held {
  if (game.mode === 'transfer') return contest()
  if (!w.droid || !w.robots.length) return STILL
  const seen = w.robots.filter((r) => !r.hidden)
  const pool = seen.length ? seen : w.robots
  const droid = w.droid
  const d = (r: WitnessThing): number => Math.hypot(r.x - droid.x, r.y - droid.y)
  const t = pool.reduce((a, b) => (d(b) < d(a) ? b : a))
  if (d(t) < 36 && seen.length) return { x: 0, y: 0, fire: true }
  const dx = t.x - w.droid.x
  const dy = t.y - w.droid.y
  return { x: Math.abs(dx) > 4 ? Math.sign(dx) : 0, y: Math.abs(dy) > 4 ? Math.sign(dy) : 0, fire: false }
}

// The transfer game: the side chosen, the cursor moved to the free row worth most, a pulser put in there
// The game's `transferGame`, as the transfer's play reads it (a Voyage keeps it on each Voyager and has none:
// reading it throws)
const transferGame = (): TransferGame => (game as unknown as { transferGame: TransferGame }).transferGame

function contest (): Held {
  const t = transferGame().transfer
  const me = t.now.id === t.playerSide ? t.now : t.other
  const want = bestRow()
  if (!want) return { x: SIDE, y: 0, fire: false }
  if (me.row === want) return { x: SIDE, y: 0, fire: true }
  return { x: SIDE, y: me.row === 0 || me.row < want ? 1 : -1, fire: false }
}

// The player's free row worth most, as the robot's side would value it (0 when none is free)
function bestRow (): number {
  const t = transferGame().transfer
  const sides = transferGame().sides
  const board = t.playerSide ? RIGHT : LEFT
  const saved: [number, number | null] = [t.evaluatedSide, t.evaluatedBoard]
  t.evaluatedSide = t.playerSide ? 1 : 0
  t.evaluatedBoard = board
  let row = 0
  let top = -Infinity
  for (let r = 1; r <= ROWS_PLAYED; r++) {
    const cell = board + (r - 1) * ROW
    if (t.board.cell(cell) !== FREE) continue
    const v = (sides.value(0, cell, VALUE_DEPTH) << 16) >> 16
    if (v > top) { top = v; row = r }
  }
  ;[t.evaluatedSide, t.evaluatedBoard] = saved
  return row
}

// Toward the nearest robot (a seen one first); fire while one is seen
function hunt (w: Witness): Held {
  if (!w.droid || !w.robots.length) return STILL
  const seen = w.robots.filter((r) => !r.hidden)
  const pool = seen.length ? seen : w.robots
  const droid = w.droid
  const d = (r: WitnessThing): number => Math.hypot(r.x - droid.x, r.y - droid.y)
  const t = pool.reduce((a, b) => (d(b) < d(a) ? b : a))
  const dx = t.x - w.droid.x
  const dy = t.y - w.droid.y
  const x = Math.abs(dx) > 8 ? Math.sign(dx) : 0
  const y = Math.abs(dy) > 8 ? Math.sign(dy) : 0
  return { x, y: x === 0 && y === 0 ? 1 : y, fire: seen.length > 0 }
}

game = new Voyage({ state, data, names, stick })
let error: Error | null = null
try {
  for (let t = 0; t < 60000 && inputs.length <= reads; t++) game.tick([{ player: 1 }])
} catch (e) {
  error = e as Error
}

// The input, read by read, run together
const input: [number, number, number, number][] = []
for (const s of inputs.slice(0, reads + 1)) {
  const prev = input[input.length - 1]
  const v: [number, number, number] = [s.x, s.y, s.fire ? 1 : 0]
  if (prev && prev[1] === v[0] && prev[2] === v[1] && prev[3] === v[2]) prev[0]++
  else input.push([1, ...v])
}
const end = Math.min(reads, inputs.length - 1)
const checkpoints: number[] = []
for (let r = 300; r <= end; r += 50) checkpoints.push(r)
const doing = ({ hunt: 'hunting robots', take: 'taking robots over', hide: 'hiding from the robots', transmit: 'leaving by the nearest transmit pad', stand: 'standing' } as Record<string, string>)[then]
const play: Play = { about: `fire on the title at read ${press}, ${cleared ? 'the ship counted clear of robots (see ClearedShip), ' : ''}the droid taking the lifts to decks ${route.join(', ') || 'none'}, then ${doing} (made by explore.ts)`, input, keys: [], checkpoints }
if (cleared) play.cleared = true
fs.writeFileSync(path.join(root, 'tools/checks/plays', name + '.json'), JSON.stringify(play) + '\n')
const w = game.witness()
console.log(`${name}: ${inputs.length} reads; deck ${w.player.deck}, legs done ${leg} of ${route.length}, score ${w.player.score}, energy ${w.player.energy}, form ${w.player.form}, transfers ${game.first.player.transfers}, droid ${w.droid ? `at ${w.droid.x},${w.droid.y}` : 'away'}, robots ${w.robots.length}`)
if (error) console.log('the game stopped:', error.message)
