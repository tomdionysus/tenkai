// The contact test's two strips of 32-bit masks, one across the deck's view and one down the deck, a mask every four
// pixels: bit n set where the object in contact slot n has its box. Places are pixel offsets (multiples of 4).

const ACROSS = 112
const DOWN = 400

import type { StripsState } from '../../common/types.ts'

export class ContactStrips {
  declare across: Uint32Array
  declare down: Uint32Array

  /** @param values { across: [masks], down: [masks] } */
  constructor ({ across = [], down = [] }: Partial<StripsState> = {}) {
    this.across = new Uint32Array(ACROSS)
    this.down = new Uint32Array(DOWN)
    this.across.set(across.slice(0, ACROSS))
    this.down.set(down.slice(0, DOWN))
  }

  static get ACROSS (): number { return ACROSS }
  static get DOWN (): number { return DOWN }

  // A strip's index for a pixel offset; off the strip is a mistake in the remake
  static index (strip: Uint32Array, at: number): number {
    const i = at >> 2
    if (i < 0 || i >= strip.length) throw new Error('off the contact strip at ' + at)
    return i
  }

  mask (strip: Uint32Array, at: number): number { return strip[ContactStrips.index(strip, at)] }
  and (strip: Uint32Array, at: number, mask: number): void { strip[ContactStrips.index(strip, at)] &= mask }
  or (strip: Uint32Array, at: number, mask: number): void { strip[ContactStrips.index(strip, at)] |= mask }

  clear (): void {
    this.across.fill(0)
    this.down.fill(0)
  }

  values (): StripsState { return { across: Array.from(this.across), down: Array.from(this.down) } }
}
