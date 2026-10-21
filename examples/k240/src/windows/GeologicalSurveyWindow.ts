// GEOLOGICAL SURVEY: an asteroid's ore deposits, if it has been surveyed: its name, DEPOSITS ANALYSIS, the ten ores
// each with a bar (BarPatterns: a step for each unit of the ore, at least one, in the unit's pattern) and the amount. Not surveyed: NO GEOLOGICAL
// INFORMATION AVAILABLE... From the reports menu it is the watched asteroid's; after a scout's survey (the server's
// message) the surveyed one's, or SURVEY REPORT INVALID if the asteroid has been destroyed since.

import type { IndexedSurface } from '../../../../index.ts'
import type { Message } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'
import { BarPatterns } from './BarPatterns.ts'

export class GeologicalSurveyWindow extends GameWindow {
  declare units: number[]
  declare message: Message | null

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'geologicalSurvey' })
    this.units = gui.layout.bars.oreUnits
    this.message = null
  }

  /** The watched asteroid's survey, or a scout's report (`message`: { asteroid, survey, deposits }). */
  openWith ({ message = null }: { message?: Message | null } = {}): void {
    this.message = message
    if (!message && !this.state.watching) return
    this.show()
    if (message) this.gui.speech(5)
  }

  acts (): WindowActs {
    return {
      10: () => {
        if (this.message) this.session.act({ type: 'read', id: this.message.id })
        this.message = null
        this.close()
      }
    }
  }

  /** What is shown: { name, deposits (or null), destroyed }. */
  report (): { name: string | undefined, deposits: number[] | null, destroyed: boolean } {
    const m = this.message
    if (!m) {
      const a = this.state.watching!
      return { name: a.name, deposits: a.surveyed ? a.deposits : null, destroyed: false }
    }
    const a = (this.state.asteroids || []).find((x) => x.slot === m.survey)
    return { name: m.asteroid, deposits: m.deposits || null, destroyed: !a || a.name !== m.asteroid }
  }

  content (s: IndexedSurface): void {
    const r = this.report()
    if (r.destroyed) {
      this.gui.blocks.draw(s, 'surveyDestroyed', { param1: r.name })
      return
    }
    if (!r.deposits) {
      this.gui.blocks.draw(s, 'surveyNone', { param1: r.name })
      return
    }
    r.deposits.forEach((d, i) => {
      if (!d) return
      const unit = this.units[i]
      BarPatterns.draw(s, 96, 84 + i * 10, Math.max(1, Math.trunc(d / unit)), BarPatterns.forUnit(unit))
    })
    this.gui.blocks.draw(s, 'geologicalSurvey', Object.assign({ param1: r.name }, Object.fromEntries(r.deposits.map((d, i) => ['rows[' + i + ']', d]))))
  }
}
