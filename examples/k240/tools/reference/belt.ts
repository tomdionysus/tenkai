// A literal reading of the original's belt routines (notes/belt.md), to compare the remake's own classes against:
// the random number generator, the distance, an asteroid's appearance (place, direction, speed, number, name, ore
// deposits), one turn of the movement round (steps, leaving the sector, collisions, the nullifiers' hold) and the
// collision warning. State is plain objects; `data` is remake/data/belt.json. Not game code: the game is written as
// its own classes; this exists to check them.
//
//   npx tsx tools/reference/belt.ts --check-random <rng.json>   compares OriginalRandom with a run of the game's own
//                                                             routine in the kit's 68000 machine

import fs from 'fs'
import type { BeltData } from '../../common/types.ts'

// The game's generator: three bytes shifted through the extend flag (F_c095b4). `next(n)` answers the remainder of
// the generator's word divided by n as a signed 16-bit division (divs.w): n is read as a signed word, an overflowing
// quotient leaves the remainder 0, and a negative n gives the remainder of division by -n.
export class OriginalRandom {
  declare b: Uint8Array

  constructor (bytes: number[]) { this.b = Uint8Array.from(bytes) } // the four bytes of the seed, the first unused

  next (n: number): number {
    let d1 = this.b[3]; let d2 = this.b[2]; let d3 = this.b[1]
    let d4 = (d2 << 1) & 0xff
    let x = (d2 >> 7) & 1
    d4 ^= d3
    for (let i = 0; i < 2; i++) { const nx = (d4 >> 7) & 1; d4 = ((d4 << 1) | x) & 0xff; x = nx }
    let nx = d1 & 1; d1 = (d1 >> 1) | (x << 7); x = nx
    nx = d2 & 1; d2 = (d2 >> 1) | (x << 7); x = nx
    nx = d3 & 1; d3 = (d3 >> 1) | (x << 7)
    this.b[1] = d1; this.b[3] = d2; this.b[2] = d3
    const v = (this.b[2] << 8) | this.b[3]
    const div = (n << 16) >> 16
    if (div === 0) throw new Error('division by zero')
    const q = Math.trunc(v / div)
    if (q < -32768 || q > 32767) return 0
    return v - q * div
  }
}

// F_c1a4de: the whole-number distance, by Newton's square root from 16 (at most 11 rounds); a square of 65536 or more
// counts as 65535.
export function distance (x0: number, y0: number, x1: number, y1: number): number {
  let sq = (x0 - x1) * (x0 - x1) + (y0 - y1) * (y0 - y1)
  if (sq >= 0x10000) sq = 0xffff
  if (!sq) return 0
  let r = 16; let last = 0
  for (let i = 0; i < 11; i++) {
    r = (Math.floor(sq / r) + r) >> 1
    if (r === last) break
    last = r
  }
  return r
}

// F_c1b698: the ten ore deposits of a new asteroid.
export function deposits (rng: OriginalRandom, ores: BeltData['ores']): number[] {
  return ores.map((o) => {
    if (rng.next(100) >= o.depositChance) return 0
    return rng.next(o.depositHigh - o.depositLow + 1) + o.depositLow
  })
}

function letters (rng: OriginalRandom): string {
  const L = () => String.fromCharCode(65 + rng.next(26))
  const D = () => String.fromCharCode(48 + rng.next(10))
  const a = L(); const b = L(); const c = L()
  const d = D(); const e = D(); const f = D()
  return `AST:${a}${b}${c}-${d}${e}${f}`
}

/** An asteroid as the original's belt routines keep it. */
export interface ReferenceAsteroid {
  slot: number
  number: number
  x: number
  y: number
  fx: number
  fy: number
  direction: number
  dx: number
  dy: number
  speed: number
  radiusSquared: number
  owner: number
  alien: boolean
  known: boolean
  nullifier: boolean
  engines: boolean
  stasis: boolean
  held: boolean
  name: string
  ores: number[] | null
}

/** The belt: its slots, the numbers in use, the count, the round's cursor, and the messages raised. */
export interface ReferenceBelt {
  slots: (ReferenceAsteroid | null)[]
  numbers: Set<number>
  count: number
  cursor: number
  destroyed: boolean
  events: { message: string, asteroid: string }[]
}

// The belt: 24 slots (null when free), the set of asteroid numbers in use, the count, the round's cursor.
export function newBelt (): ReferenceBelt {
  return { slots: new Array(24).fill(null), numbers: new Set(), count: 0, cursor: 24, destroyed: false, events: [] }
}

// F_c1b4f6: an asteroid appears in spawn region `region`, unless an asteroid is already in the region's box (then the
// asteroid found there is answered, as the original does). Answers the asteroid.
export function appear (belt: ReferenceBelt, rng: OriginalRandom, data: BeltData, region: number): ReferenceAsteroid | null {
  const r = data.spawnRegions[region]
  const [bx, by] = r.box
  for (const a of belt.slots) {
    if (a && a.x >= bx && a.x < bx + 40 && a.y >= by && a.y < by + 40) return a
  }
  const slot = belt.slots.indexOf(null)
  if (slot < 0) return null
  let x = r.point[0] + rng.next(16) - 8
  if (x < 0) x = 0
  if (x >= 320) x = 319
  let y = r.point[1] + rng.next(16) - 8
  if (y < 0) y = 0
  if (y >= 200) y = 199
  const direction = r.directions[rng.next(8)]
  const [dx, dy] = data.directions[direction]
  const speed = data.speeds[rng.next(16)]
  let number = rng.next(24)
  while (belt.numbers.has(number)) { number--; if (number < 0) number = 23 }
  belt.numbers.add(number)
  const kind = data.asteroidKinds[number]
  const a: ReferenceAsteroid = {
    slot, number, x, y, fx: 0, fy: 0, direction, dx, dy, speed, radiusSquared: kind.radiusSquared,
    owner: 0, alien: false, known: false, nullifier: false, engines: false, stasis: false, held: false,
    name: letters(rng), ores: null
  }
  belt.count++
  a.ores = deposits(rng, data.ores)
  belt.slots[slot] = a
  return a
}

// F_c1b4dc: a random appearance: at the start of a game in regions 18-39, later (after a destruction) in 0-21.
export function appearAtRandom (belt: ReferenceBelt, rng: OriginalRandom, data: BeltData, atStart: boolean): ReferenceAsteroid | null {
  if (belt.count === 24) return null
  let region = rng.next(22)
  if (atStart) region += 18
  return appear(belt, rng, data, region)
}

function destroy (belt: ReferenceBelt, a: ReferenceAsteroid, why: string): void {
  belt.slots[a.slot] = null
  belt.numbers.delete(a.number)
  belt.count--
  belt.destroyed = true
  if (a.owner === 3) belt.events.push({ message: why, asteroid: a.name })
}

// F_c1b6d2: one step of a move. Answers false when the asteroid left the sector (it is destroyed).
export function step (belt: ReferenceBelt, a: ReferenceAsteroid): boolean {
  if (a.stasis || a.held) return true
  let { x, y } = a
  let fx = a.fx + a.dx
  if (fx < 0) { fx += 256; x-- } else if (fx >= 256) { fx -= 256; x++ }
  let fy = a.fy + a.dy
  if (fy < 0) { fy += 256; y-- } else if (fy >= 256) { fy -= 256; y++ }
  if (x <= 0 || x >= 312 || y < 0 || y >= 200) { destroy(belt, a, 'collided'); return false }
  Object.assign(a, { x, y, fx, fy })
  return true
}

// F_c1b2be: every nullifier holds its own asteroid and every other one within 45 that is not in stasis or under
// engines.
export function hold (belt: ReferenceBelt): void {
  for (const a of belt.slots) if (a) a.held = false
  for (const n of belt.slots) {
    if (!n || !n.nullifier) continue
    n.held = true
    for (const a of belt.slots) {
      if (!a || a.held || a.stasis || a === n || a.engines) continue
      if (distance(n.x, n.y, a.x, a.y) < 45) a.held = true
    }
  }
}

// F_c1b754: the asteroid against every other: closer than the sum of the squared radii (squared distance) and both
// are destroyed.
export function collide (belt: ReferenceBelt, a: ReferenceAsteroid): ReferenceAsteroid | null {
  for (const b of belt.slots) {
    if (!b || b === a) continue
    const sq = (b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)
    if (sq < a.radiusSquared + b.radiusSquared) {
      destroy(belt, a, 'collided')
      destroy(belt, b, 'collided')
      return b
    }
  }
  return null
}

// F_c1b7be: after a destruction, random(4) - 1 asteroids try to arrive (none to three).
export function arrivals (belt: ReferenceBelt, rng: OriginalRandom, data: BeltData): void {
  belt.destroyed = false
  let n = rng.next(4) - 1
  while (n >= 0) { appearAtRandom(belt, rng, data, false); n-- }
}

// F_c1b444: one turn of the movement round (the original runs one turn each pass of its screen loop, about 24 a
// day): the next slot moves its speed + 1 steps, then is tested for collisions; after the 24th slot the holds are
// worked out again.
export function turn (belt: ReferenceBelt, rng: OriginalRandom, data: BeltData): void {
  if (belt.count === 0) { arrivals(belt, rng, data); return }
  belt.cursor++
  if (belt.cursor >= 24) { hold(belt); belt.cursor = 0 }
  const a = belt.slots[belt.cursor]
  if (a && !a.stasis) {
    if (a.speed >= 0 && a.speed < 128) {
      for (let i = 0; i <= a.speed; i++) if (belt.slots[a.slot] !== a || !step(belt, a)) break
    }
    if (belt.slots[a.slot] === a) collide(belt, a)
  }
  if (belt.destroyed) arrivals(belt, rng, data)
}

// F_c1b340 (every 21 days): a colony not holding by a nullifier nor held, with another asteroid within 26 that is
// not itself holding or held, is warned (once per pair a round); the other asteroid becomes known.
export function collisionWarnings (belt: ReferenceBelt): { colony: string, other: string }[] {
  const out: { colony: string, other: string }[] = []
  const warned = new Set<ReferenceAsteroid>()
  for (const a of belt.slots) {
    if (!a || a.owner !== 3 || a.nullifier || a.held) continue
    for (const b of belt.slots) {
      if (!b || b === a) continue
      if (distance(b.x, b.y, a.x, a.y) >= 26) continue
      if (b.nullifier || b.held || warned.has(b)) continue
      warned.add(b); warned.add(a)
      b.known = true
      out.push({ colony: a.name, other: b.name })
      break
    }
  }
  return out
}

/** A run of the game's own generator in the kit's machine (tools/reference/random_check.py). */
interface RandomCheck {
  seed: string
  ns: number[]
  out: number[]
  state: string
}

if (process.argv[2] === '--check-random') {
  const r: RandomCheck = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
  const seed = (r.seed.match(/../g) || []).map((h) => parseInt(h, 16))
  const rng = new OriginalRandom(seed)
  const got = r.ns.map((n) => rng.next(n))
  const bad = got.findIndex((v, i) => v !== r.out[i])
  const state = Array.from(rng.b).map((v) => v.toString(16).padStart(2, '0')).join('')
  console.log(bad < 0 && state === r.state ? `random: ${got.length} draws agree` : `random: differs at ${bad}`)
}
