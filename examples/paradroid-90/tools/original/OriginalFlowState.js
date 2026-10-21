// The flow's own words where the original keeps them (see FlowState): a word each, and the first ship's record.

import { OriginalPart } from './OriginalPart.js'

const WORDS = ['startWanted', 'framesPerWait', 'shipCount', 'inputDevice']

export class OriginalFlowState extends OriginalPart {
  read () {
    const m = this.memory
    const out = {}
    for (const k of WORDS) out[k] = m.word(this.at(k))
    out.shipRecord = m.long(this.at('shipRecord'))
    return out
  }

  write (values) {
    const m = this.memory
    for (const k of WORDS) m.setWord(this.at(k), values[k])
    m.setLong(this.at('shipRecord'), values.shipRecord)
  }
}
