// The game's angles and turns. An angle is 8 bits, 256 to the circle, 0 along +x and 64 down the screen; sines
// are signed 16-bit numbers from the original's table, 1 being 0x4000. The angle to a point is found as the original finds it: the
// distance by three or four rounds of Newton's method, the sine of the angle by a signed division, then six halving
// steps through the sine table.

const ANGLES = 0x100 // the circle's angles, a sine each
const QUARTER = 0x40 // a quarter circle: the cosine's angle on from the sine's
const HALF = 0x80 // half the circle

// Newton's method's rounds at most, and how far the turn's test of ahead is scaled down
const ROUNDS = 4
const AHEAD_SHIFT = 5

// The search through the sine table (counting two to an angle): where it starts (an eighth of the circle), its first step,
// the flips to the quarter left of the axis and to the half below it, and its steps
const SEARCH_START = 0x40
const SEARCH_STEP = 0x20
const SEARCH_LEFT = 0x80
const SEARCH_BELOW = 0x180
const SEARCH_STEPS = 6

// How far turnTo turns as the point is further round, and the most
const TURNS = [1, 2, 5, 10, 19, 32]
const MOST_TURN = 32

/** A quotient and its remainder. */
export interface Division {
  q: number
  r: number
}

export class Geometry {
  declare sines: number[]

  /**
   * @param options
   * @param options.sines the original's sine table (exported)
   */
  constructor ({ sines }: { sines: number[] }) {
    this.sines = sines.slice(0, ANGLES)
  }

  /** A number's low 16 bits as a signed 16-bit number. */
  static signed16 (v: number): number { return ((v & 0xffff) << 16) >> 16 }

  /** [sin, cos] of an angle, as the table's numbers. */
  sinCos (angle: number): [number, number] {
    const a = angle & 0xff
    return [this.sines[a], this.sines[(a + QUARTER) & 0xff]]
  }

  /** The velocity an object's speed and heading give it: [vx, vy] as 32-bit numbers, 16 bits of whole and 16 of fraction. */
  velocity (speed: number, heading: number): [number, number] {
    const [sin, cos] = this.sinCos(heading)
    const s = Geometry.signed16(speed)
    return [(cos * s) >> 8, (sin * s) >> 8]
  }

  /**
   * A 32-bit number divided by a 16-bit one: quotient and remainder, or null when the quotient does not fit 16 bits
   * (the caller then keeps the dividend, as the original does).
   */
  static divide (dividend: number, divisor: number): Division | null {
    const d = divisor & 0xffff
    const n = dividend >>> 0
    const q = Math.floor(n / d)
    if (q > 0xffff) return null
    return { q, r: n % d }
  }

  /** The same, signed: null when the quotient does not fit a signed 16-bit number. */
  static divideSigned (dividend: number, divisor: number): Division | null {
    const d = Geometry.signed16(divisor)
    const n = dividend | 0
    const q = Math.trunc(n / d)
    if (q > 0x7fff || q < -0x8000) return null
    return { q, r: n - q * d }
  }

  /** The angle from the origin to (dx, dy), each a signed 16-bit number. */
  angleTo (dx: number, dy: number): number {
    return this.angleAndRange(dx, dy).angle
  }

  /** The angle to (dx, dy) and the distance the original found on the way (its integer root). */
  angleAndRange (dx: number, dy: number): { angle: number, range: number } {
    let x = Geometry.signed16(dx)
    let y = Geometry.signed16(dy)
    const sx = x
    const sy = y
    if (x < 0) x = -x
    if (y < 0) y = -y
    x &= 0xffff
    y &= 0xffff
    const sum = x + y
    const half = sum >> 1
    if (half === 0) return { angle: x, range: y }
    const square = (x * x + y * y) >>> 0
    let root = half & 0xffff
    let last = square
    for (let round = 0; round < ROUNDS; round++) {
      const div = Geometry.divide(square, root)
      if (div) last = (div.r << 16 | div.q) >>> 0
      const w = (root + (last & 0xffff)) & 0xffff
      root = (Geometry.signed16(w) >> 1) & 0xffff
      if (round < ROUNDS - 1 && (last & 0xffff) === root) break
    }
    const sine = Geometry.divideSigned((sy << 16) >> 2, root)
    const s = sine ? Geometry.signed16(sine.q) : Geometry.signed16((sy << 16) >> 2)
    let at = SEARCH_START
    let step = SEARCH_STEP
    if (sx < 0) { at ^= SEARCH_LEFT; step = -SEARCH_STEP }
    if (s < 0) at ^= SEARCH_BELOW
    for (let i = 0; i < SEARCH_STEPS; i++) {
      const t = this.sines[at >> 1]
      if (s === t) break
      if (s < t) at -= step
      else at += step
      step >>= 1
    }
    return { angle: (at >> 1) & 0xffff, range: root }
  }

  /**
   * How far to turn, at most `most`, from `heading` toward a point (dx, dy) away: 0 when nearly ahead, then 1, 2, 5,
   * 10, 19 or 32 as the point is further round, signed to the side it is on.
   */
  turnTo (heading: number, most: number, dx: number, dy: number): number {
    const [sin, cos] = this.sinCos(heading)
    const x = Geometry.signed16(dx)
    const y = Geometry.signed16(dy)
    const side = (y * cos - x * sin) | 0
    const off = Math.abs(side)
    let ahead = ((y * sin + x * cos) | 0) >> AHEAD_SHIFT
    if (ahead >= off) return 0
    const steps = TURNS
    let turn = MOST_TURN
    for (let i = 0; i < TURNS.length - 1; i++) {
      ahead = (ahead * 2) | 0
      if (ahead >= off) { turn = steps[i]; break }
    }
    if (turn > Geometry.signed16(most)) turn = Geometry.signed16(most)
    return side < 0 ? -turn : turn
  }

  /**
   * An 8-bit angle turned toward a target by at most `step` (the 8-bit difference and step compared signed, as the
   * original does): the target when it is within the step, else the angle moved the step its way. The bits of
   * `current` above its low 8 are kept.
   */
  stepToward (target: number, current: number, step: number): number {
    const t = target & 0xff
    const c = current & 0xff
    const s = step & 0xff
    let diff = ((t - c) << 24) >> 24
    if (diff === 0) return current
    const signed = (v: number): number => (v << 24) >> 24
    let out: number
    if (diff > 0) {
      out = signed(diff) < signed(s) ? t : c + s
    } else {
      diff = -diff
      if (diff === HALF) out = c - s
      else out = signed(diff) < signed(s) ? t : c - s
    }
    return (current & ~0xff) | (out & 0xff)
  }
}
