// The end screen's row of eight blocks of static across the middle, each showing one of its frames at random (not the
// one the last such pick showed).

import { Thing } from './Thing.js'
import { StaticBlock } from './StaticBlock.js'

const BLOCKS = 8
const X = 0x20 // the row's place on the screen, its blocks 32 apart
const Y = 0x60
const BLOCK_WIDTH = 32

export class StaticRow extends Thing {
  /**
   * @param {object} options
   * @param {Things} options.things
   * @param {Dice} options.dice
   */
  constructor ({ things, dice }) {
    super()
    this.things = things
    this.dice = dice
  }

  * life () {
    for (let i = 0; i < BLOCKS; i++) this.things.addAfter(this, new StaticBlock({ dice: this.dice, x: X + i * BLOCK_WIDTH, y: Y }))
  }
}
