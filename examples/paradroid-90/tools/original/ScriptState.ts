// What the object scripts share besides the mobs: the last test's result (what a script branches or counts on), the
// last pick from a script's list (so the next differs), the contact bits every object reports along with its own, the
// alarm's countdown, and the lists the maker last made a mob and a child from. The numbers are 16 bits and wrap, as
// the original keeps them; the lists are places in the scripts.

import type { ScriptStateField, ScriptsState } from '../../common/types.ts'

const SIXTEEN_BIT = ['result', 'lastPick', 'shared', 'alarm'] as const satisfies readonly ScriptStateField[]

/** The 16-bit numbers (each kept in its `_` field). */
export interface ScriptState extends Record<ScriptStateField, number>, Record<`_${ScriptStateField}`, number> {}

export class ScriptState {
  declare madeFrom: number
  declare childMadeFrom: number

  /** @param values the fields to start with (see `values`) */
  constructor ({ madeFrom = 0, childMadeFrom = 0, ...numbers }: Partial<ScriptsState> = {}) {
    for (const k of SIXTEEN_BIT) this[`_${k}` as const] = 0
    this.madeFrom = madeFrom
    this.childMadeFrom = childMadeFrom
    Object.assign(this, numbers)
  }

  static get SIXTEEN_BIT (): readonly ScriptStateField[] { return SIXTEEN_BIT }

  get signedResult (): number { return (this.result << 16) >> 16 }
  get signedAlarm (): number { return (this.alarm << 16) >> 16 }

  values (): ScriptsState {
    const out: Partial<ScriptsState> = { madeFrom: this.madeFrom, childMadeFrom: this.childMadeFrom }
    for (const k of SIXTEEN_BIT) out[k] = this[k]
    return out as ScriptsState
  }

  static {
    for (const k of SIXTEEN_BIT) {
      Object.defineProperty(ScriptState.prototype, k, {
        get (this: ScriptState): number { return this[`_${k}` as const] },
        set (this: ScriptState, v: number) { this[`_${k}` as const] = v & 0xffff }
      })
    }
  }
}
