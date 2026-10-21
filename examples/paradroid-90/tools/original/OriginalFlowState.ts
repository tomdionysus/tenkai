// The flow's own words where the original keeps them (see FlowState): a word each, and the first ship's record.

import { OriginalPart } from './OriginalPart.ts'

import type { FlowStateValues } from '../../common/types.ts'

const WORDS = ['startWanted', 'framesPerWait', 'shipCount', 'inputDevice'] as const

export class OriginalFlowState extends OriginalPart {
  read (): FlowStateValues {
    const m = this.memory
    const out: Partial<FlowStateValues> = {}
    for (const k of WORDS) out[k] = m.word(this.at(k))
    out.shipRecord = m.long(this.at('shipRecord'))
    return out as FlowStateValues
  }

  write (values: FlowStateValues): void {
    const m = this.memory
    for (const k of WORDS) m.setWord(this.at(k), values[k])
    m.setLong(this.at('shipRecord'), values.shipRecord)
  }
}
