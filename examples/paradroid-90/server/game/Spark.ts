// One of the nine sparks that fan out as the droid materialises (it shoots out, turns round and drifts back) or is
// transmitted off a cleared ship (it drifts out): over 20 passes, dropping two sparkles a pass. It is made on the
// droid's whole pixel, and drifts from a whole pixel (where it is put on the screen), on the screen itself (it does not
// scroll with the deck), as its sparkles do.

import { Thing } from './Thing.ts'
import { Sparkle } from './Sparkle.ts'
import type { Things } from './Things.ts'
import type { Dice } from './Dice.ts'
import type { Geometry } from '../../common/Geometry.ts'
import type { Turns } from './types.ts'

const OUT_SPEED = 16384
const OUT_STEPS = 4
const BACK_SPEED = 3072
const HALF_TURN = 128
const PASSES = 20
const SPARKLE_OFFSET = 8 << 16

export class Spark extends Thing {
  declare outward: boolean
  declare things: Things
  declare dice: Dice
  declare geometry: Geometry
  declare heading: number

  /**
   * @param options
   * @param options.things
   * @param options.dice
   * @param options.geometry
   * @param options.x the droid's place (16.16)
   * @param options.y
   * @param options.heading
   * @param options.outward whether it shoots out and turns round first
   */
  constructor ({ things, dice, geometry, x, y, heading, outward = true }: { things: Things, dice: Dice, geometry: Geometry, x: number, y: number, heading: number, outward?: boolean }) {
    super({ x: x & ~0xffff, y: y & ~0xffff })
    this.onDeck = true
    this.onScreen = true
    this.outward = outward
    this.things = things
    this.dice = dice
    this.geometry = geometry
    this.heading = heading
  }

  * life (): Turns {
    if (this.outward) {
      const [ox, oy] = this.geometry.velocity(OUT_SPEED, this.heading)
      for (let i = 0; i < OUT_STEPS; i++) {
        this.x = (this.x + ox) | 0
        this.y = (this.y + oy) | 0
      }
      this.heading = (this.heading + HALF_TURN) & 0xffff
    }
    this.x = this.x & ~0xffff
    this.y = this.y & ~0xffff
    const [vx, vy] = this.geometry.velocity(BACK_SPEED, this.heading)
    for (let i = 0; i < PASSES; i++) {
      for (let k = 0; k < 2; k++) {
        this.things.addAfter(this, new Sparkle({ dice: this.dice, geometry: this.geometry, x: this.x + SPARKLE_OFFSET, y: this.y + SPARKLE_OFFSET, seen: this.seen }))
      }
      this.x = (this.x + vx) | 0
      this.y = (this.y + vy) | 0
      yield
    }
  }
}
