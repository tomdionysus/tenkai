// A sparkle left by one of the droid's arriving sparks: a short flicker (one of four) drifting off at a random
// heading on the screen.

import { Thing } from './Thing.ts'
import type { Dice } from './Dice.ts'
import type { Geometry } from '../../common/Geometry.ts'
import type { Turns, ViewLine } from './types.ts'

const FLICKERS = [5, 4, 3, 2] // each flicker's frames
const FLICKERING = ['sparkle0', 'sparkle1', 'sparkle2', 'sparkle3'] // and its animation: its colours
const POINT = 0x14
const DEPTH = 0x14
const SPEED = 512
const HEADINGS = 255

export class Sparkle extends Thing {
  declare dice: Dice
  declare geometry: Geometry
  declare flicker: number

  /**
   * @param options
   * @param options.dice
   * @param options.geometry
   * @param options.x where it starts on the screen (16.16)
   * @param options.y
   * @param options.seen where the views stood when its spark was put on the screen (it moves on the screen)
   */
  constructor ({ dice, geometry, x, y, seen = null }: { dice: Dice, geometry: Geometry, x: number, y: number, seen?: Map<ViewLine, number> | null }) {
    super({ x, y, depth: DEPTH })
    this.dice = dice
    this.geometry = geometry
    this.flicker = 0
    this.onDeck = true
    this.onScreen = true
    if (seen) this.seen = new Map(seen)
    this.draw = POINT
  }

  * life (): Turns {
    this.flicker = this.dice.masked(3)
    this.animate(FLICKERING[this.flicker])
    const heading = this.dice.between(0, HEADINGS)
    const [vx, vy] = this.geometry.velocity(SPEED, heading)
    // A frame a pass; gone the pass after its flicker has stopped
    for (let i = 0; i <= FLICKERS[this.flicker]; i++) {
      this.x = (this.x + vx) | 0
      this.y = (this.y + vy) | 0
      yield
    }
  }
}
