// The intelligence reports (the original's mode 9), over the spy satellite's picture, for the asteroid picked on the
// spy map: INTELLIGENCE CONTROL... with the intelligence fund, the eight reports with their prices, EXIT. A click on a
// report buys it (each is paid once a visit: clicked again it shows what was bought) and its row blinks for 100
// frames while the answer shows below; then the menu is still again. Short of funds: INSUFFICIENT FUNDS FOR THAT
// REPORT! instead, for as long. A click on the bottom line leaves. The server answers each report bought with a
// 'report' event (`answer`).

import type { IndexedSurface, TextValues } from '../../../../index.ts'
import type { ReportAnswer } from '../../common/types.ts'
import { FullScreen } from '../FullScreen.ts'
import type { WithGui } from '../types.ts'

/** A report bought, as the server answers it: which, on what, and what it found. */
export type BoughtReport = ReportAnswer & { report: number, target: string }

export class IntelligenceScreen extends FullScreen {
  /** The asteroid reported on (its slot). */
  declare target: number | null
  declare answers: Record<number, BoughtReport>
  declare asked: Set<number>
  declare selected: number
  declare blink: number
  declare short: number

  constructor ({ gui }: WithGui) {
    super({ gui, picture: 'satellite' })
    this.target = null
    this.answers = {}
    this.asked = new Set()
    this.selected = -1
    this.blink = 0
    this.short = 0
  }

  /** Where things are: the rows clicked, the leaving line, the message, how long a report and a message show. */
  static get LAYOUT (): { top: number, rows: number, leave: number, messageX: number, messageY: number, frames: number } {
    return { top: 40, rows: 8, leave: 180, messageX: 16, messageY: 140, frames: 100 }
  }

  /** The reports in the menu's order, by the names the prices are kept under. */
  static get REPORTS (): string[] {
    return ['POPULATION', 'MISSILE INVENTORY', 'NUMBER OF ENEMY ASTEROIDS', 'OUR ASTEROIDS KNOWN TO ENEMY', 'BUILDING INVENTORY', 'MAKEUP OF DEPLOYED FLEET', 'DESTINATION OF DEPLOYED FLEET', 'DESTINATION OF MISSILE STRIKE']
  }

  /** Opened on an asteroid with a spy satellite over it: nothing bought yet this visit. */
  openOn (slot: number): void {
    this.target = slot
    this.answers = {}
    this.asked = new Set()
    this.selected = -1
    this.blink = 0
    this.short = 0
    this.open()
  }

  get prices (): number[] {
    const p = this.gui.assets.military.intelligence.prices
    return IntelligenceScreen.REPORTS.map((name) => p[name])
  }

  /** The server's answer to a report bought. */
  answer (data: BoughtReport | null | undefined): void {
    if (data && Number.isInteger(data.report)) this.answers[data.report] = data
  }

  press (x: number, y: number): void {
    const L = IntelligenceScreen.LAYOUT
    if (y >= L.leave) {
      this.close()
      return
    }
    const row = Math.floor((y - L.top) / 10)
    if (y < L.top || row >= L.rows) return
    this.selected = row
    this.blink = L.frames
    // Open in a mission: the corporation is sent
    if (this.prices[row] > this.state!.corporation!.funds.INTELLIGENCE) {
      this.short = L.frames
      return
    }
    this.short = 0
    if (this.asked.has(row)) return
    this.asked.add(row)
    // Opened on a target
    this.gui.session.act({ type: 'report', target: this.target!, report: row })
  }

  /** Text as this screen writes it: the bold font, its fifth plane always set. */
  ink (s: IndexedSurface, text: string, x: number, y: number, colour: number): void {
    this.gui.text.draw(s, text, x, y, { font: 'window', colour: colour & 15, window: true })
  }

  content (s: IndexedSurface): void {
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
  menu (s: IndexedSurface): void {
    // Drawn while the corporation is sent
    const values: TextValues = { 'fund.intelligence': this.state!.corporation!.funds.INTELLIGENCE, flag: (row: number) => row === this.selected && this.blink > 0 && !!(this.blink & 1) }
    this.prices.forEach((p, i) => { values['reportCosts[' + i + ']'] = p })
    this.gui.blocks.draw(s, 'intelligenceMenu', values, { font: 'window', window: true })
  }

  /** A report's answer drawn with its block. */
  report (s: IndexedSurface, a: BoughtReport): void {
    // The blocks' colour (20) is already a palette entry with the fifth plane: not a window's colour
    const block = (name: string, values: TextValues = {}): void => this.gui.blocks.draw(s, name, values, { font: 'window', window: false })
    const none = (text: number): string => this.text(text)
    // Each report's answer has its own fields
    switch (a.report) {
      case 0: return block('reportPopulation', { param1: a.population })
      case 1: {
        const m = a.missiles!
        return block('reportMissiles', { param1: m.low, param2: m.medium, param3: m.high, param4: m.other })
      }
      case 2: return block('reportEnemyAsteroids', { param1: a.asteroids })
      case 3: {
        const names = a.known || []
        const values: TextValues = {}
        names.slice(0, 6).forEach((n, i) => { values['param' + (i + 1)] = n })
        if (!names.length) values.param1 = none(595)
        return block('reportKnown', values)
      }
      case 4: {
        const b = a.buildings!
        return block('reportBuildings', { param1: b.general, param2: b.defence, param3: b.offence, param4: b.power })
      }
      case 5: return a.fleet ? block('reportFleet', { param1: a.fleet.others, param2: a.fleet.battleships }) : block('reportNoFleet')
      case 6: return a.destination ? block('reportFleetDestination', { param1: a.destination }) : block('reportNoFleet')
      case 7: return a.strike ? block('reportStrike', { param1: a.strike }) : block('reportNoStrike')
    }
  }
}
