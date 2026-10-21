// The consoles' state where the original keeps it (see ConsoleState).

import { OriginalPart } from './OriginalPart.ts'

import type { ConsolesState } from '../../common/types.ts'

const LIGHTS = 5
const WORDS = ['databaseState', 'robotShown', 'robotLast', 'letterAt'] as const

export class OriginalConsoles extends OriginalPart {
  read (): ConsolesState {
    const m = this.memory
    const out: Partial<ConsolesState> = {
      choice: m.word(this.at('consoleChoice')),
      lights: this.words(this.at('consoleLights'), LIGHTS),
      robotText: m.long(this.at('robotText')),
      letterShown: m.byte(this.at('letterShown'))
    }
    for (const k of WORDS) out[k] = m.word(this.at(k))
    return out as ConsolesState
  }

  write (values: ConsolesState): void {
    const m = this.memory
    m.setWord(this.at('consoleChoice'), values.choice)
    values.lights.forEach((v, i) => m.setWord(this.at('consoleLights') + i * 2, v))
    m.setLong(this.at('robotText'), values.robotText)
    m.setByte(this.at('letterShown'), values.letterShown)
    for (const k of WORDS) m.setWord(this.at(k), values[k])
  }
}
