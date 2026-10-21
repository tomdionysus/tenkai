// A backdrop of hexagons laid in columns, each one of its pictures at random or none (the title's, Get Ready's and the
// end's backgrounds): made all at once, each hexagon draws for its picture in its first turn, shows for two passes,
// and is gone, leaving its picture on the screen.

import { Thing } from './Thing.ts'
import { Lasting } from './Lasting.ts'
import type { Things } from './Things.ts'
import type { Dice } from './Dice.ts'
import type { Turns } from './types.ts'

/** Where the hexagons' columns go: see `columns`. */
export interface HexagonColumns {
  x: number
  y: number
  step: number
  across: number
  columns: number[]
  offsets: number[]
}

const LOOK = { draw: 0x40, frameBase: 0x81, depth: 0xc }
const PASSES = 3

export class Hexagons extends Thing {
  declare things: Things
  declare dice: Dice
  declare places: [number, number][]
  declare choose: (draw: number) => number | null

  /**
   * @param options
   * @param options.things
   * @param options.dice
   * @param options.places each hexagon's [x, y] on the screen
   * @param options.choose `(draw) => picture` from a draw of 0 to 15 (null: none shown)
   */
  constructor ({ things, dice, places, choose }: { things: Things, dice: Dice, places: [number, number][], choose: (draw: number) => number | null }) {
    super()
    this.things = things
    this.dice = dice
    this.places = places
    this.choose = choose
  }

  /**
   * Places down columns `step` apart, the columns `across` apart, from (x, y): `columns` is how many hexagons each
   * column holds, and each column starts `offsets[i]` lower than the first (the hexagons' stagger).
   */
  static columns ({ x, y, step, across, columns, offsets }: HexagonColumns): [number, number][] {
    const out: [number, number][] = []
    columns.forEach((n, i) => {
      for (let k = 0; k < n; k++) out.push([x + i * across, y + offsets[i] + k * step])
    })
    return out
  }

  // Every hexagon made in its one turn (each takes its first turn straight after, the last made first)
  * life (): Turns {
    for (const [x, y] of this.places) {
      this.things.addAfter(this, new Lasting({
        passes: PASSES,
        look: LOOK,
        x,
        y,
        chosen: (h) => {
          const picture = this.choose(this.dice.masked(15))
          if (picture === null) return false
          h.heldStep = picture
          return true
        }
      }))
    }
  }
}
