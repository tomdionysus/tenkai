// The end screen's row of eight blocks of static across the middle, each showing one of its frames at random (not the
// one the last such pick showed).

import { Thing } from './Thing.ts'
import { StaticBlock } from './StaticBlock.ts'
import type { Things } from './Things.ts'
import type { Dice } from './Dice.ts'
import type { Turns } from './types.ts'

const BLOCKS = 8
const X = 0x20 // the row's place on the screen, its blocks 32 apart
const Y = 0x60
const BLOCK_WIDTH = 32

export class StaticRow extends Thing {
  declare things: Things
  declare dice: Dice

  /**
   * @param options
   * @param options.things
   * @param options.dice
   */
  constructor ({ things, dice }: { things: Things, dice: Dice }) {
    super()
    this.things = things
    this.dice = dice
  }

  * life (): Turns {
    for (let i = 0; i < BLOCKS; i++) this.things.addAfter(this, new StaticBlock({ dice: this.dice, x: X + i * BLOCK_WIDTH, y: Y }))
  }
}
