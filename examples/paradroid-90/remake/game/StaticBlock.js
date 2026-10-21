// A block of static in the end screen's row: one of its frames, not the one the last such pick showed.

import { Thing } from './Thing.js'

const FRAMES = 3
const BLOCK_PASSES = 3 // it shows for two passes and goes in the third
const SPRITE = 4
const DEPTH = 8
const PICTURE = 0x192

export class StaticBlock extends Thing {
  constructor ({ dice, x, y }) {
    super({ x: x << 16, y: y << 16, depth: DEPTH })
    this.dice = dice
    this.draw = SPRITE
    this.frameBase = PICTURE
  }

  * life () {
    this.holdFrame(this.dice.another(0, FRAMES))
    yield * this.wait(BLOCK_PASSES - 1)
  }
}
