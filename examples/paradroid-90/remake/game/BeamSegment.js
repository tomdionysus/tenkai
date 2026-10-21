// A segment of a beam (742's weapon, see Shot): shown for four passes where the beam passed, its picture a line the
// beam's way (one of four: opposite ways share theirs).

import { Thing } from './Thing.js'

const PASSES = 4
const SPRITE = 4
const DEPTH = 0x10
const PICTURE = 0x115
const LINES = 3

export class BeamSegment extends Thing {
  /**
   * @param {object} options
   * @param {number} options.x where the beam passed (16.16)
   * @param {number} options.y
   * @param {number} options.direction the beam's way, of eight
   */
  constructor ({ x, y, direction }) {
    super({ x, y, depth: DEPTH })
    this.onDeck = true
    this.draw = SPRITE
    this.frameBase = PICTURE + (direction & LINES)
  }

  * life () {
    yield * this.wait(PASSES)
  }
}
