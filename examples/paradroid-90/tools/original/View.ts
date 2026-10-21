// The view over the deck: where it stands (`y` the deck line at its top, `x` across), the step a script asked it to
// move this pass, the highest it may go (from the deck's height), and the screen's ring of lines it is drawn into:
// the ring's line at the view's top, the rows still to draw as the view moves (up when negative), the deck rows the
// ring holds (top and bottom, in deck lines) and the ring's line for its top row, and the map row the ring draws next.
// The view is the original's (scrolled by its scripts and kept within the deck by its own rules), not a camera that
// follows; the numbers are 16 bits and wrap, as the original keeps them, and the ring's lines move in their low 8 bits.

import type { ViewField, ViewState } from '../../common/types.ts'

const SIXTEEN_BIT = ['x', 'y', 'step', 'topLimit', 'ringTop', 'rowsToDraw', 'rowTop', 'rowBottom', 'ringRowTop'] as const satisfies readonly ViewField[]
const BOTTOM = 0x540

/** The 16-bit numbers (each kept in its `_` field). */
export interface View extends Record<ViewField, number>, Record<`_${ViewField}`, number> {}

export class View {
  declare ringRow: number | null

  /** @param values the fields to start with (see `values`) */
  constructor (values: Partial<ViewState> = {}) {
    for (const k of SIXTEEN_BIT) this[`_${k}` as const] = 0
    this.ringRow = 0
    Object.assign(this, values)
  }

  static get SIXTEEN_BIT (): readonly ViewField[] { return SIXTEEN_BIT }

  /** The lowest the view goes: its top line with the deck's bottom row at the screen's foot. */
  static get BOTTOM (): number { return BOTTOM }

  static signed (v: number): number { return (v << 16) >> 16 }

  get signedY (): number { return View.signed(this.y) }
  get signedStep (): number { return View.signed(this.step) }
  get signedTopLimit (): number { return View.signed(this.topLimit) }
  get signedRingTop (): number { return View.signed(this.ringTop) }
  get signedRowsToDraw (): number { return View.signed(this.rowsToDraw) }
  get signedRowBottom (): number { return View.signed(this.rowBottom) }

  /** The ring's line at the view's top (the low 8 bits of its number). */
  get ringLine (): number { return this.ringTop & 0xff }
  set ringLine (v: number) { this.ringTop = (this.ringTop & 0xff00) | (v & 0xff) }

  /** The ring's line for its top row (likewise). */
  get ringRowLine (): number { return this.ringRowTop & 0xff }
  set ringRowLine (v: number) { this.ringRowTop = (this.ringRowTop & 0xff00) | (v & 0xff) }

  /** Every field, as the census compares them. */
  values (): ViewState {
    const out: Partial<ViewState> = { ringRow: this.ringRow }
    for (const k of SIXTEEN_BIT) out[k] = this[k]
    return out as ViewState
  }

  // The numbers wrap at 16 bits
  static {
    for (const k of SIXTEEN_BIT) {
      Object.defineProperty(View.prototype, k, {
        get (this: View): number { return this[`_${k}` as const] },
        set (this: View, v: number) { this[`_${k}` as const] = v & 0xffff }
      })
    }
  }
}
