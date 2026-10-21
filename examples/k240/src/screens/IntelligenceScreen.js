// The intelligence reports (the original's mode 9), over the spy satellite's picture, for the asteroid picked on the
// spy map: INTELLIGENCE CONTROL... with the intelligence fund, the eight reports with their prices, EXIT. A click on a
// report buys it (each is paid once a visit: clicked again it shows what was bought) and its row blinks for 100
// frames while the answer shows below; then the menu is still again. Short of funds: INSUFFICIENT FUNDS FOR THAT
// REPORT! instead, for as long. A click on the bottom line leaves. The server answers each report bought with a
// 'report' event (`answer`).

import { FullScreen } from '../FullScreen.js'

export class IntelligenceScreen extends FullScreen {
  constructor ({ gui }) {
    super({ gui, picture: 'satellite' })
    this.target = null
    this.answers = {}
    this.asked = new Set()
    this.selected = -1
    this.blink = 0
    this.short = 0
  }

  /** Where things are: the rows clicked, the leaving line, the message, how long a report and a message show. */
  static get LAYOUT () {
    return { top: 40, rows: 8, leave: 180, messageX: 16, messageY: 140, frames: 100 }
  }

  /** The reports in the menu's order, by the names the prices are kept under. */
  static get REPORTS () {
    return ['POPULATION', 'MISSILE INVENTORY', 'NUMBER OF ENEMY ASTEROIDS', 'OUR ASTEROIDS KNOWN TO ENEMY', 'BUILDING INVENTORY', 'MAKEUP OF DEPLOYED FLEET', 'DESTINATION OF DEPLOYED FLEET', 'DESTINATION OF MISSILE STRIKE']
  }

  /** Opened on an asteroid with a spy satellite over it: nothing bought yet this visit. */
  openOn (slot) {
    this.target = slot
    this.answers = {}
    this.asked = new Set()
    this.selected = -1
    this.blink = 0
    this.short = 0
    this.open()
  }

  get prices () {
    const p = this.gui.assets.military.intelligence.prices
    return IntelligenceScreen.REPORTS.map((name) => p[name])
  }

  /** The server's answer to a report bought. */
  answer (data) {
    if (data && Number.isInteger(data.report)) this.answers[data.report] = data
  }

  press (x, y) {
    const L = IntelligenceScreen.LAYOUT
    if (y >= L.leave) {
      this.close()
      return
    }
    const row = Math.floor((y - L.top) / 10)
    if (y < L.top || row >= L.rows) return
    this.selected = row
    this.blink = L.frames
    if (this.prices[row] > this.state.corporation.funds.INTELLIGENCE) {
      this.short = L.frames
      return
    }
    this.short = 0
    if (this.asked.has(row)) return
    this.asked.add(row)
    this.gui.session.act({ type: 'report', target: this.target, report: row })
  }

  /** Text as this screen writes it: the bold font, its fifth plane always set. */
  ink (s, text, x, y, colour) {
    this.gui.text.draw(s, text, x, y, { font: 'window', colour: colour & 15, window: true })
  }

  content (s) {
    if (!this.state || !this.state.corporation) return
    this.menu(s)
    const L = IntelligenceScreen.LAYOUT
    if (this.short > 0) {
      this.ink(s, this.text(594), L.messageX, L.messageY, 20)
      this.short--
    } else if (this.selected >= 0 && this.answers[this.selected]) this.report(s, this.answers[this.selected])
    if (this.blink > 0 && --this.blink === 0) this.selected = -1
  }

  /** The menu (the block intelligenceMenu, each row after a skip), the chosen row left out every other frame while it blinks. */
  menu (s) {
    const values = { 'fund.intelligence': this.state.corporation.funds.INTELLIGENCE, flag: (row) => row === this.selected && this.blink > 0 && !!(this.blink & 1) }
    this.prices.forEach((p, i) => { values['reportCosts[' + i + ']'] = p })
    this.gui.blocks.draw(s, 'intelligenceMenu', values, { font: 'window', window: true })
  }

  /** A report's answer drawn with its block. */
  report (s, a) {
    // The blocks' colour (20) is already a palette entry with the fifth plane: not a window's colour
    const block = (name, values = {}) => this.gui.blocks.draw(s, name, values, { font: 'window', window: false })
    const none = (text) => this.text(text)
    switch (a.report) {
      case 0: return block('reportPopulation', { param1: a.population })
      case 1: return block('reportMissiles', { param1: a.missiles.low, param2: a.missiles.medium, param3: a.missiles.high, param4: a.missiles.other })
      case 2: return block('reportEnemyAsteroids', { param1: a.asteroids })
      case 3: {
        const names = a.known || []
        const values = {}
        names.slice(0, 6).forEach((n, i) => { values['param' + (i + 1)] = n })
        if (!names.length) values.param1 = none(595)
        return block('reportKnown', values)
      }
      case 4: return block('reportBuildings', { param1: a.buildings.general, param2: a.buildings.defence, param3: a.buildings.offence, param4: a.buildings.power })
      case 5: return a.fleet ? block('reportFleet', { param1: a.fleet.others, param2: a.fleet.battleships }) : block('reportNoFleet')
      case 6: return a.destination ? block('reportFleetDestination', { param1: a.destination }) : block('reportNoFleet')
      case 7: return a.strike ? block('reportStrike', { param1: a.strike }) : block('reportNoStrike')
    }
  }
}
