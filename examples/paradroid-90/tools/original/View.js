// The view over the deck: where it stands (`y` the deck line at its top, `x` across), the step a script asked it to
// move this pass, the highest it may go (from the deck's height), and the screen's ring of lines it is drawn into:
// the ring's line at the view's top, the rows still to draw as the view moves (up when negative), the deck rows the
// ring holds (top and bottom, in deck lines) and the ring's line for its top row, and the map row the ring draws next.
// The view is the original's (scrolled by its scripts and kept within the deck by its own rules), not a camera that
// follows; the numbers are 16 bits and wrap, as the original keeps them, and the ring's lines move in their low 8 bits.

const SIXTEEN_BIT = ['x', 'y', 'step', 'topLimit', 'ringTop', 'rowsToDraw', 'rowTop', 'rowBottom', 'ringRowTop']
const BOTTOM = 0x540

export class View {
  /** @param {object} values the fields to start with (see `values`) */
  constructor (values = {}) {
    for (const k of SIXTEEN_BIT) this['_' + k] = 0
    this.ringRow = 0
    Object.assign(this, values)
  }

  static get SIXTEEN_BIT () { return SIXTEEN_BIT }

  /** The lowest the view goes: its top line with the deck's bottom row at the screen's foot. */
  static get BOTTOM () { return BOTTOM }

  static signed (v) { return (v << 16) >> 16 }

  get signedY () { return View.signed(this.y) }
  get signedStep () { return View.signed(this.step) }
  get signedTopLimit () { return View.signed(this.topLimit) }
  get signedRingTop () { return View.signed(this.ringTop) }
  get signedRowsToDraw () { return View.signed(this.rowsToDraw) }
  get signedRowBottom () { return View.signed(this.rowBottom) }

  /** The ring's line at the view's top (the low 8 bits of its number). */
  get ringLine () { return this.ringTop & 0xff }
  set ringLine (v) { this.ringTop = (this.ringTop & 0xff00) | (v & 0xff) }

  /** The ring's line for its top row (likewise). */
  get ringRowLine () { return this.ringRowTop & 0xff }
  set ringRowLine (v) { this.ringRowTop = (this.ringRowTop & 0xff00) | (v & 0xff) }

  /** Every field, as the census compares them. */
  values () {
    const out = { ringRow: this.ringRow }
    for (const k of SIXTEEN_BIT) out[k] = this[k]
    return out
  }

  // The numbers wrap at 16 bits
  static {
    for (const k of SIXTEEN_BIT) {
      Object.defineProperty(View.prototype, k, {
        get () { return this['_' + k] },
        set (v) { this['_' + k] = v & 0xffff }
      })
    }
  }
}
