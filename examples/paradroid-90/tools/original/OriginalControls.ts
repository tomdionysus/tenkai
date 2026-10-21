// The stick and fire as last read, and the pass clock, where the original keeps them (see Controls and Clock).

import { OriginalPart } from './OriginalPart.ts'

import type { ControlsState } from '../../common/types.ts'

const STICK: Record<'x' | 'y' | 'angle', string> = { x: 'stick', y: 'stickY', angle: 'stickAngle' }
const FIRE = ['fireHeld', 'fireBefore', 'firePressed', 'fireHeldStill'] as const

export class OriginalControls extends OriginalPart {
  read (): ControlsState {
    const m = this.memory
    const out: Partial<ControlsState> = {}
    for (const [k, place] of Object.entries(STICK) as [keyof typeof STICK, string][]) out[k] = m.sword(this.at(place))
    for (const k of FIRE) out[k] = m.word(this.at(k))
    return out as ControlsState
  }

  /** The pass clock. */
  clock (): number { return this.memory.word(this.at('passClock')) }

  write (controls: ControlsState, clock: number): void {
    const m = this.memory
    for (const [k, place] of Object.entries(STICK) as [keyof typeof STICK, string][]) m.setWord(this.at(place), controls[k])
    for (const k of FIRE) m.setWord(this.at(k), controls[k])
    m.setWord(this.at('passClock'), clock)
  }
}
