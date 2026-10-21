// What the scripts share, where the original keeps it (see ScriptState).

import { OriginalPart } from './OriginalPart.js'
import { ScriptState } from './ScriptState.js'

const PLACES = { result: 'testResult', lastPick: 'lastPick', shared: 'sharedContacts', alarm: 'alarmCountdown' }

export class OriginalScripts extends OriginalPart {
  read () {
    const m = this.memory
    const out = { madeFrom: m.long(this.at('objectScriptKept')), childMadeFrom: m.long(this.at('childScriptKept')) }
    for (const k of ScriptState.SIXTEEN_BIT) out[k] = m.word(this.at(PLACES[k]))
    return out
  }

  write (values) {
    const m = this.memory
    m.setLong(this.at('objectScriptKept'), values.madeFrom)
    m.setLong(this.at('childScriptKept'), values.childMadeFrom)
    for (const k of ScriptState.SIXTEEN_BIT) m.setWord(this.at(PLACES[k]), values[k])
  }
}
