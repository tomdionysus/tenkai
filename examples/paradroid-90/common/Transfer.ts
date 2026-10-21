import { TransferBoard } from './TransferBoard.ts'
import { TransferSide } from './TransferSide.ts'
import type { TransferField, TransferSideValues, TransferValues } from './types.ts'

// The transfer game's state: the board, the side being worked on and the other (the original works on one side at a
// time and swaps them), the player's side (0 left, 0x1c right), each droid's pulsers, the result (the owners summed,
// 14 a draw), how many parts are still busy, this pass's move and fire, the input's skipped reads, the side and circuit
// the robot's values were worked out for, where the circuit's printing has reached, and the indicator's blink. The
// numbers are 16 bits and wrap, as the original keeps them.

const SIXTEEN_BIT = ['drawX', 'drawY', 'result', 'playerSide', 'droidPulsers', 'robotPulsers', 'active', 'move', 'fire', 'evaluatedSide', 'inputSkip', 'blink'] as const satisfies readonly TransferField[]

/** The transfer game's values to start with: any of its numbers, its board, its sides' values. */
export type TransferStart = Partial<Record<TransferField, number>> & {
  board?: number[]
  now?: Partial<TransferSideValues>
  other?: Partial<TransferSideValues>
  evaluatedBoard?: number | null
}

/** The 16-bit numbers (each kept in its `_` field). */
export interface Transfer extends Record<TransferField, number>, Record<`_${TransferField}`, number> {}

export class Transfer {
  declare evaluatedBoard: number | null
  declare board: TransferBoard
  declare now: TransferSide
  declare other: TransferSide

  /** @param values the fields to start with (see `values`) */
  constructor ({ board = [], now = {}, other = {}, ...numbers }: TransferStart = {}) {
    for (const k of SIXTEEN_BIT) this[`_${k}` as const] = 0
    this.evaluatedBoard = null
    this.board = new TransferBoard(board)
    this.now = new TransferSide(now)
    this.other = new TransferSide(other)
    Object.assign(this, numbers)
  }

  static get SIXTEEN_BIT (): readonly TransferField[] { return SIXTEEN_BIT }

  /** The other side becomes the one worked on. */
  swap (): void {
    [this.now, this.other] = [this.other, this.now]
  }

  get signedMove (): number { return (this.move << 16) >> 16 }

  values (): TransferValues {
    const out: Partial<TransferValues> = { board: this.board.values(), now: this.now.values(), other: this.other.values(), evaluatedBoard: this.evaluatedBoard }
    for (const k of SIXTEEN_BIT) out[k] = this[k]
    return out as TransferValues
  }

  static {
    for (const k of SIXTEEN_BIT) {
      Object.defineProperty(Transfer.prototype, k, {
        get (this: Transfer): number { return this[`_${k}` as const] },
        set (this: Transfer, v: number) { this[`_${k}` as const] = v & 0xffff }
      })
    }
  }
}
