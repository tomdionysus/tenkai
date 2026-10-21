// One side of the transfer game: its pictures (its own and the other side's frames for the parts it lights), who it
// is, its sound and colours, where its circuit is drawn (x, and the step between columns), its pulsers left, the row
// its cursor is on (0 none) and the row it aims for (the robot's), and its circuit on the board (a cell number, null
// before the first game). The numbers are 16 bits and wrap, as the original keeps them.

import type { TransferSideField, TransferSideValues } from './types.ts'

const SIXTEEN_BIT = ['frames', 'framesOther', 'id', 'sound', 'colour', 'colourWord', 'x', 'step', 'pulsers', 'row', 'aim'] as const satisfies readonly TransferSideField[]

/** The 16-bit numbers (each kept in its `_` field). */
export interface TransferSide extends Record<TransferSideField, number>, Record<`_${TransferSideField}`, number> {}

export class TransferSide {
  declare board: number | null

  /** @param values the fields to start with (see `values`) */
  constructor (values: Partial<TransferSideValues> = {}) {
    for (const k of SIXTEEN_BIT) this[`_${k}` as const] = 0
    this.board = null
    Object.assign(this, values)
  }

  static get SIXTEEN_BIT (): readonly TransferSideField[] { return SIXTEEN_BIT }

  values (): TransferSideValues {
    const out: Partial<TransferSideValues> = { board: this.board }
    for (const k of SIXTEEN_BIT) out[k] = this[k]
    return out as TransferSideValues
  }

  static {
    for (const k of SIXTEEN_BIT) {
      Object.defineProperty(TransferSide.prototype, k, {
        get (this: TransferSide): number { return this[`_${k}` as const] },
        set (this: TransferSide, v: number) { this[`_${k}` as const] = v & 0xffff }
      })
    }
  }
}
