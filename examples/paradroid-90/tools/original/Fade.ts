// The screen's fade: the level the palette is shown at (0 black to 255 full), the step it moves by each pass toward
// its target (0 when still), and the palette faded (a place in the original's data). The numbers are 16 bits and
// wrap, as the original keeps them.

import type { FadeState } from '../../common/types.ts'

/** The fade's 16-bit numbers. */
type FadeField = 'step' | 'level' | 'target'

const SIXTEEN_BIT = ['step', 'level', 'target'] as const satisfies readonly FadeField[]

/** The 16-bit numbers (each kept in its `_` field). */
export interface Fade extends Record<FadeField, number>, Record<`_${FadeField}`, number> {}

export class Fade {
  declare palette: number

  /** @param values the fields to start with (see `values`) */
  constructor (values: Partial<FadeState> = {}) {
    for (const k of SIXTEEN_BIT) this[`_${k}` as const] = 0
    this.palette = 0
    Object.assign(this, values)
  }

  static get SIXTEEN_BIT (): readonly FadeField[] { return SIXTEEN_BIT }

  /** Whether the fade is still moving. */
  get moving (): boolean { return this.step !== 0 }

  get signedStep (): number { return (this.step << 16) >> 16 }
  get signedLevel (): number { return (this.level << 16) >> 16 }
  get signedTarget (): number { return (this.target << 16) >> 16 }

  /** Every field, as the census compares them. */
  values (): FadeState {
    const out: Partial<FadeState> = { palette: this.palette }
    for (const k of SIXTEEN_BIT) out[k] = this[k]
    return out as FadeState
  }

  // The numbers wrap at 16 bits
  static {
    for (const k of SIXTEEN_BIT) {
      Object.defineProperty(Fade.prototype, k, {
        get (this: Fade): number { return this[`_${k}` as const] },
        set (this: Fade, v: number) { this[`_${k}` as const] = v & 0xffff }
      })
    }
  }
}
