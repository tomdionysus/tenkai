// The screen's fade: the level the palette is shown at (0 black to 255 full), the step it moves by each pass toward
// its target (0 when still), and the palette faded (a place in the original's data). The numbers are 16 bits and
// wrap, as the original keeps them.

const SIXTEEN_BIT = ['step', 'level', 'target']

export class Fade {
  /** @param {object} values the fields to start with (see `values`) */
  constructor (values = {}) {
    for (const k of SIXTEEN_BIT) this['_' + k] = 0
    this.palette = 0
    Object.assign(this, values)
  }

  static get SIXTEEN_BIT () { return SIXTEEN_BIT }

  /** Whether the fade is still moving. */
  get moving () { return this.step !== 0 }

  get signedStep () { return (this.step << 16) >> 16 }
  get signedLevel () { return (this.level << 16) >> 16 }
  get signedTarget () { return (this.target << 16) >> 16 }

  /** Every field, as the census compares them. */
  values () {
    const out = { palette: this.palette }
    for (const k of SIXTEEN_BIT) out[k] = this[k]
    return out
  }

  // The numbers wrap at 16 bits
  static {
    for (const k of SIXTEEN_BIT) {
      Object.defineProperty(Fade.prototype, k, {
        get () { return this['_' + k] },
        set (v) { this['_' + k] = v & 0xffff }
      })
    }
  }
}
