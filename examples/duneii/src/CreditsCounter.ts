// The credits counter as the original runs it (OpenDUNE's GUI_DrawCredits): a Tenkai RollingCounter, running toward
// the house's credits a GUI tick at a time by a quarter of the difference (at least 1, at most 128) gathered in
// eighths, a digit that changes rolling: the old one moves up out of its box while the new one comes up from below.
// The six boxes' picture (SHAPES 0, sprite 12, 64 x 9) at (256, 4), then a digit sprite 4 pixels into each box, 10
// apart (SHAPES 2-11, sprites 14-23; blank 13), clipped to the boxes' rows.

import { RollingCounter } from '../../../index.ts'
import type { IndexedSheet, IndexedSurface } from '../../../index.ts'

export class CreditsCounter {
  declare rolling: RollingCounter

  constructor () {
    this.rolling = new RollingCounter({ divisor: 4, most: 128, fraction: CreditsCounter.DIGIT_HEIGHT })
  }

  static get BOX_LEFT () { return 256 }
  static get BOXES () { return 12 }
  static get BOX_TOP () { return 4 }
  static get BOX_ROWS () { return 9 }
  static get DIGIT_HEIGHT () { return 8 }

  /** The number shown. */
  get shown (): number | null {
    return this.rolling.shown
  }

  /** One GUI tick toward the credits. */
  tick (credits: number): void {
    this.rolling.step(credits)
  }

  /** The six boxes' digits, rolling where they change, clipped to the boxes' rows. */
  draw (frame: IndexedSurface, sprites: IndexedSheet, dx: number): void {
    if (this.rolling.shown === null) return
    const offset = this.rolling.offset
    // Counting down, the number below comes in from above
    const base = offset < 0 ? 1 - CreditsCounter.DIGIT_HEIGHT : 1
    const top = CreditsCounter.BOX_TOP
    const clip = { x: dx + CreditsCounter.BOX_LEFT, y: top, width: 64, height: CreditsCounter.BOX_ROWS }
    // The sheet's boxes and digits are always there
    const digit = (c: string) => sprites.get(c === ' ' ? 13 : 14 + Number(c))!
    frame.blit(sprites.get(CreditsCounter.BOXES)!, { dx: dx + CreditsCounter.BOX_LEFT, dy: top, clip })
    this.rolling.digits(6).forEach((d, i) => {
      const x = dx + CreditsCounter.BOX_LEFT + i * 10 + 4
      if (!d.rolling) return frame.blit(digit(d.from), { dx: x, dy: top + 1, clip })
      frame.blit(digit(d.from), { dx: x, dy: top + base - offset, clip })
      frame.blit(digit(d.to), { dx: x, dy: top + base + CreditsCounter.DIGIT_HEIGHT - offset, clip })
    })
  }
}
