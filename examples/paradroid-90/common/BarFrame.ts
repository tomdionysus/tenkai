// A frame of colour bars: how far down from the mob it starts, and its colours (one a line, going round after the
// last).

import type { BarFrameValues } from './types.ts'

export class BarFrame {
  declare last: number
  declare down: number
  declare colours: number[]

  /** @param values { last, down, colours } */
  constructor ({ last, down, colours }: BarFrameValues) {
    this.last = last
    this.down = down
    this.colours = colours
  }
}
