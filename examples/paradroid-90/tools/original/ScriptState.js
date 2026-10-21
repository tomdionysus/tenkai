// What the object scripts share besides the mobs: the last test's result (what a script branches or counts on), the
// last pick from a script's list (so the next differs), the contact bits every object reports along with its own, the
// alarm's countdown, and the lists the maker last made a mob and a child from. The numbers are 16 bits and wrap, as
// the original keeps them; the lists are places in the scripts.

const SIXTEEN_BIT = ['result', 'lastPick', 'shared', 'alarm']

export class ScriptState {
  /** @param {object} values the fields to start with (see `values`) */
  constructor ({ madeFrom = 0, childMadeFrom = 0, ...numbers } = {}) {
    for (const k of SIXTEEN_BIT) this['_' + k] = 0
    this.madeFrom = madeFrom
    this.childMadeFrom = childMadeFrom
    Object.assign(this, numbers)
  }

  static get SIXTEEN_BIT () { return SIXTEEN_BIT }

  get signedResult () { return (this.result << 16) >> 16 }
  get signedAlarm () { return (this.alarm << 16) >> 16 }

  values () {
    const out = { madeFrom: this.madeFrom, childMadeFrom: this.childMadeFrom }
    for (const k of SIXTEEN_BIT) out[k] = this[k]
    return out
  }

  static {
    for (const k of SIXTEEN_BIT) {
      Object.defineProperty(ScriptState.prototype, k, {
        get () { return this['_' + k] },
        set (v) { this['_' + k] = v & 0xffff }
      })
    }
  }
}
