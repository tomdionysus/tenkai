// The client's keys turned into the player's command for a logic tick (Stick): the directions held and fire.

import type { Input } from '../../../index.ts'
import type { StickInput } from '../common/types.ts'

export class GameKeys {
  declare input: Input

  /** @param input Tenkai's input, with the actions up, down, left, right and fire */
  constructor (input: Input) {
    this.input = input
  }

  /** The command for this tick: what is held now. */
  read (): StickInput {
    const i = this.input
    return { up: i.down('up'), down: i.down('down'), left: i.down('left'), right: i.down('right'), fire: i.down('fire') }
  }
}
