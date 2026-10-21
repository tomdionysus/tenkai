// A segment of a beam (742's weapon, see Shot): shown for four passes where the beam passed, its picture a line the
// beam's way (one of four: opposite ways share theirs).

import { Thing } from './Thing.ts'
import type { Turns } from './types.ts'

const PASSES = 4
const SPRITE = 4
const DEPTH = 0x10
const PICTURE = 0x115
const LINES = 3

export class BeamSegment extends Thing {
  /**
   * @param options
   * @param options.x where the beam passed (16.16)
   * @param options.y
   * @param options.direction the beam's way, of eight
   */
  constructor ({ x, y, direction }: { x: number, y: number, direction: number }) {
    super({ x, y, depth: DEPTH })
    this.onDeck = true
    this.draw = SPRITE
    this.frameBase = PICTURE + (direction & LINES)
  }

  * life (): Turns {
    yield * this.wait(PASSES)
  }
}
