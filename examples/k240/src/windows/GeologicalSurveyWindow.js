// GEOLOGICAL SURVEY: an asteroid's ore deposits, if it has been surveyed: its name, DEPOSITS ANALYSIS, the ten ores
// each with a bar (a step for each unit of the ore, at least one) and the amount. Not surveyed: NO GEOLOGICAL
// INFORMATION AVAILABLE... From the reports menu it is the watched asteroid's; after a scout's survey (the server's
// message) the surveyed one's, or SURVEY REPORT INVALID if the asteroid has been destroyed since.

import { GameWindow } from '../GameWindow.js'

export class GeologicalSurveyWindow extends GameWindow {
  constructor ({ gui }) {
    super({ gui, name: 'geologicalSurvey' })
    this.units = gui.layout.bars.oreUnits
    this.message = null
  }

  /** The watched asteroid's survey, or a scout's report (`message`: { asteroid, survey, deposits }). */
  openWith ({ message = null } = {}) {
    this.message = message
    if (!message && !this.state.watching) return
    this.show()
    if (message) this.gui.speech(5)
  }

  acts () {
    return {
      10: () => {
        if (this.message) this.session.act({ type: 'read', id: this.message.id })
        this.message = null
        this.close()
      }
    }
  }

  /** What is shown: { name, deposits (or null), destroyed }. */
  report () {
    const m = this.message
    if (!m) {
      const a = this.state.watching
      return { name: a.name, deposits: a.surveyed ? a.deposits : null, destroyed: false }
    }
    const a = (this.state.asteroids || []).find((x) => x.slot === m.survey)
    return { name: m.asteroid, deposits: m.deposits || null, destroyed: !a || a.name !== m.asteroid }
  }

  /** A deposit's bar: a step of 4 pixels (3 in the ore's colour, the fourth lighter) a unit, 7 high. */
  bar (s, x, y, steps, colour) {
    for (let i = 0; i < Math.min(20, steps); i++) {
      s.fill(x + i * 4, y, 3, 7, colour + 16)
      s.fill(x + i * 4 + 3, y, 1, 7, colour + 17)
    }
  }

  /** The bar's colour by the ore's unit: the common ores red, the middle ones orange, the rare green. */
  static colour (unit) {
    switch (unit) {
      case 50: return 8
      case 5: return 6
      default: return 10
    }
  }

  content (s) {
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
      this.bar(s, 96, 84 + i * 10, Math.max(1, Math.trunc(d / unit)), GeologicalSurveyWindow.colour(unit))
    })
    this.gui.blocks.draw(s, 'geologicalSurvey', Object.assign({ param1: r.name }, Object.fromEntries(r.deposits.map((d, i) => ['rows[' + i + ']', d]))))
  }
}
