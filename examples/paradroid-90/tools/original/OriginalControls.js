// The stick and fire as last read, and the pass clock, where the original keeps them (see Controls and Clock).

import { OriginalPart } from './OriginalPart.js'

const STICK = { x: 'stick', y: 'stickY', angle: 'stickAngle' }
const FIRE = ['fireHeld', 'fireBefore', 'firePressed', 'fireHeldStill']

export class OriginalControls extends OriginalPart {
  read () {
    const m = this.memory
    const out = {}
    for (const [k, place] of Object.entries(STICK)) out[k] = m.sword(this.at(place))
    for (const k of FIRE) out[k] = m.word(this.at(k))
    return out
  }

  /** The pass clock. */
  clock () { return this.memory.word(this.at('passClock')) }

  write (controls, clock) {
    const m = this.memory
    for (const [k, place] of Object.entries(STICK)) m.setWord(this.at(place), controls[k])
    for (const k of FIRE) m.setWord(this.at(k), controls[k])
    m.setWord(this.at('passClock'), clock)
  }
}
