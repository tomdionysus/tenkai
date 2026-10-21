// One side of the transfer game: its pictures (its own and the other side's frames for the parts it lights), who it
// is, its sound and colours, where its circuit is drawn (x, and the step between columns), its pulsers left, the row
// its cursor is on (0 none) and the row it aims for (the robot's), and its circuit on the board (a cell number, null
// before the first game). The numbers are 16 bits and wrap, as the original keeps them.

const SIXTEEN_BIT = ['frames', 'framesOther', 'id', 'sound', 'colour', 'colourWord', 'x', 'step', 'pulsers', 'row', 'aim']

export class TransferSide {
  /** @param {object} values the fields to start with (see `values`) */
  constructor (values = {}) {
    for (const k of SIXTEEN_BIT) this['_' + k] = 0
    this.board = null
    Object.assign(this, values)
  }

  static get SIXTEEN_BIT () { return SIXTEEN_BIT }

  values () {
    const out = { board: this.board }
    for (const k of SIXTEEN_BIT) out[k] = this[k]
    return out
  }

  static {
    for (const k of SIXTEEN_BIT) {
      Object.defineProperty(TransferSide.prototype, k, {
        get () { return this['_' + k] },
        set (v) { this['_' + k] = v & 0xffff }
      })
    }
  }
}
