// The station's four bulbs and their consoles (notes/lifts.md section 3): each bulb drifts out of tune now and
// then; out of tune it heats, and at the top of its scale it explodes and the game is lost. At the console in its
// bulb room the player matches two Lissajous figures, the bulb's and his own, with two sliders.

// The bulb rooms (zones), whose alien count speeds the drift
import { Snapshot } from './Snapshot.ts'
import type { Copied } from './Snapshot.ts'
import type { Emit } from './types.ts'

const ROOMS = [0, 13, 17, 30]
// The drift timers' starting values, and the 16 tunings a bulb can drift to
const TIMERS = [0x100, 0x230, 0x240, 0x176]
const TUNINGS: [number, number][] = [[6, 2], [3, 4], [5, 1], [2, 1], [3, 2], [1, 3], [4, 2], [3, 6], [4, 4], [6, 3], [4, 1], [4, 2], [4, 3], [4, 6], [2, 4], [2, 6]]

/** A Lissajous figure's phases and frequencies. */
export interface Figure {
  px: number
  fx: number
  py: number
  fy: number
}

/** A bulb: its number, whether out of tune, its heat, its drift timer, the player's figure and the bulb's. */
export interface Bulb {
  n: number
  unstable: boolean
  level: number
  timer: number
  player: Figure
  bulb: Figure
}

/** What the bulbs ask of the station. */
export interface BulbsGame {
  random: { next (): number }
  /** Aliens per zone, 2 each. */
  counts (): number[]
  emit: Emit
}

/** The bulbs' state as plain data. */
export type BulbsSnapshot = ReturnType<Bulbs['snapshot']>

export class Bulbs {
  declare game: BulbsGame
  declare list: Bulb[]
  declare ticks: number

  /**
   * @param game { random (the original's generator), counts() (aliens per zone, 2 each), emit(name, data) }
   */
  constructor (game: BulbsGame) {
    this.game = game
    this.list = [0, 1, 2, 3].map((n) => ({
      n,
      unstable: false,
      level: 8,
      timer: TIMERS[n],
      // Phases and frequencies of the player's figure and the bulb's (the original's figure table, a record of 16 bytes per bulb)
      player: { px: 0, fx: 1, py: 0, fy: 1 },
      bulb: { px: 0, fx: 1, py: 0, fy: 1 }
    }))
    this.ticks = 0
  }

  /** One logic tick. */
  tick (): void {
    this.ticks++
    for (const b of this.list) {
      const unstable = b.player.fx !== b.bulb.fx || b.player.fy !== b.bulb.fy
      if (unstable !== b.unstable) {
        b.unstable = unstable
        this.game.emit('message', { id: unstable ? 4 : 59, param: b.n })
      }
    }
    if (this.ticks & 63) return
    for (const b of this.list) {
      if (!b.unstable) b.level = Math.max(8, b.level - 1)
      else if (b.level < 72) {
        b.level++
        if (b.level === 36) this.game.emit('message', { id: 57, param: b.n })
        if (b.level >= 56) this.game.emit('message', { id: 5, param: b.n })
        if (b.level === 72) this.game.emit('exploded', b.n)
      }
      // The drift: faster in a room with 4 or more aliens
      b.timer -= this.game.counts()[ROOMS[b.n]] >= 8 ? 2 : 1
      if (b.timer < 0) {
        b.timer = 0x100
        const [fx, fy] = TUNINGS[this.game.random.next() & 15]
        b.bulb.fx = fx
        b.bulb.fy = fy
      }
    }
  }

  /**
   * Set one of the player's frequencies at the console from the pointer's height: 1 at the
   * bottom to 7 at the top; the figures restart in step.
   */
  setSlider (b: Bulb, axis: 'x' | 'y', pointerY: number): void {
    const f = ((Math.max(0, 0x62 - pointerY) + 8) >> 4) + 1
    b.player[axis === 'x' ? 'fx' : 'fy'] = Math.min(7, f)
    b.player.px = b.bulb.px
    b.player.py = b.bulb.py
  }

  /**
   * While its console shows, each tick the bulb's two figures turn: the X phases by 3 times their frequency, the Y
   * phases by theirs (measured in the emulator: once a logic tick, not once a frame).
   */
  turn (b: Bulb): void {
    for (const s of [b.player, b.bulb]) {
      s.px = (s.px + 3 * s.fx) % 360
      s.py = (s.py + s.fy) % 360
    }
  }

  snapshot (): Copied<Bulbs, 'game'> {
    return Snapshot.copy<Bulbs, 'game'>(this, ['game'])
  }

  restore (s: BulbsSnapshot): void {
    Object.assign(this, Snapshot.clone(s))
  }
}
