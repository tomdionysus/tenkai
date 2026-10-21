// "Get Ready": the screen cleared, a framed window over a backdrop of hexagons, and two panel pictures (colour bars)
// that hold for 30 passes and then cycle. The flow fades it in and prints the message over it.

import { Thing } from './Thing.ts'
import { Hexagons } from './Hexagons.ts'
import { Lasting } from './Lasting.ts'
import type { LastingLook } from './Lasting.ts'
import type { Things } from './Things.ts'
import type { Dice } from './Dice.ts'
import type { Turns } from './types.ts'

// Its pictures: the screen cleared (a box of colour 1, for two passes), the window (a box of colour 3 within its
// clip), the two panel pictures (colour bars over 144 lines from line 32: a picture held for 30 passes, then the
// pictures cycling)
const BOX = 0x30
const CLEAR_PASSES = 2
const WINDOW_CLIP = { top: 32, barTop: 31, bottom: 176, left: 32, right: 288 }
const WINDOW: LastingLook = { draw: BOX, step: 3, depth: 4, clip: WINDOW_CLIP }
const WINDOW_PASSES = 3
const PANEL_Y = 0x20
const PANELS: LastingLook[] = [{ draw: 0x08, frameBase: 7, depth: 8, offset: 0x90 }, { draw: 0x0c, frameBase: 6, depth: 8, offset: 0x90 }]
const PANEL_FRAME = 4
const PANEL_HOLD = 30
const PANEL_CYCLE = 'getReadyPanels'

export class GetReady extends Thing {
  declare things: Things
  declare dice: Dice

  /**
   * @param options
   * @param options.things where its parts take their turns
   * @param options.dice
   */
  constructor ({ things, dice }: { things: Things, dice: Dice }) {
    super()
    this.things = things
    this.dice = dice
    this.draw = BOX
    this.heldStep = 1
  }

  /** The hexagons' places: a column down each side, and the top and bottom of the columns between. */
  static get HEXAGONS (): [number, number][] {
    const out: [number, number][] = []
    for (let k = 0; k < 5; k++) out.push([24, 24 + k * 32])
    for (let i = 0; i < 4; i++) {
      const x = 48 + i * 48
      out.push([x, 8], [x, 168], [x + 24, 24], [x + 24, 152])
    }
    out.push([240, 8], [240, 168])
    for (let k = 0; k < 5; k++) out.push([264, 24 + k * 32])
    return out
  }

  /** A hexagon's picture from a draw of 0 to 15. */
  static PICTURE (n: number): number {
    switch (n) {
      case 0: case 1: return 1
      case 2: case 3: return 2
      default: return 0
    }
  }

  // Its parts (the last made first in the turns), then the screen cleared for two passes
  * life (): Turns {
    this.things.addAfter(this, new Lasting({ passes: WINDOW_PASSES, look: WINDOW }))
    this.things.addAfter(this, new Hexagons({ things: this.things, dice: this.dice, places: GetReady.HEXAGONS, choose: GetReady.PICTURE }))
    for (const look of PANELS) this.things.addAfter(this, new Lasting({ look: Object.assign({ step: PANEL_FRAME }, look), y: PANEL_Y, later: { passes: PANEL_HOLD, animation: PANEL_CYCLE } }))
    yield * this.wait(CLEAR_PASSES)
    this.hidden = true
    for (;;) yield
  }
}
