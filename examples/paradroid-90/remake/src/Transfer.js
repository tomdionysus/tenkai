import { TransferBoard } from './TransferBoard.js'
import { TransferSide } from './TransferSide.js'

// The transfer game's state: the board, the side being worked on and the other (the original works on one side at a
// time and swaps them), the player's side (0 left, 0x1c right), each droid's pulsers, the result (the owners summed,
// 14 a draw), how many parts are still busy, this pass's move and fire, the input's skipped reads, the side and circuit
// the robot's values were worked out for, where the circuit's printing has reached, and the indicator's blink. The
// numbers are 16 bits and wrap, as the original keeps them.

const SIXTEEN_BIT = ['drawX', 'drawY', 'result', 'playerSide', 'droidPulsers', 'robotPulsers', 'active', 'move', 'fire', 'evaluatedSide', 'inputSkip', 'blink']

export class Transfer {
  /** @param {object} values the fields to start with (see `values`) */
  constructor ({ board = [], now = {}, other = {}, ...numbers } = {}) {
    for (const k of SIXTEEN_BIT) this['_' + k] = 0
    this.evaluatedBoard = null
    this.board = new TransferBoard(board)
    this.now = new TransferSide(now)
    this.other = new TransferSide(other)
    Object.assign(this, numbers)
  }

  static get SIXTEEN_BIT () { return SIXTEEN_BIT }

  /** The other side becomes the one worked on. */
  swap () {
    [this.now, this.other] = [this.other, this.now]
  }

  get signedMove () { return (this.move << 16) >> 16 }

  values () {
    const out = { board: this.board.values(), now: this.now.values(), other: this.other.values(), evaluatedBoard: this.evaluatedBoard }
    for (const k of SIXTEEN_BIT) out[k] = this[k]
    return out
  }

  static {
    for (const k of SIXTEEN_BIT) {
      Object.defineProperty(Transfer.prototype, k, {
        get () { return this['_' + k] },
        set (v) { this['_' + k] = v & 0xffff }
      })
    }
  }
}
