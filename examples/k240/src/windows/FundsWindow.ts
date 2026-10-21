// COLONY ANALYSIS, the financial fund status: the money and the four funds (construction, vehicles, intelligence,
// missiles), each amount shown and as three bars: the fives of thousands (0-19), the hundreds of thousands (0-9) and
// the millions (0-10). A click on a fund's bars sets that part of it; the difference comes from the money
// or goes back to it.

import type { IndexedSurface } from '../../../../index.ts'
import type { FundName } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'

const FUNDS: FundName[] = ['CONSTRUCTION', 'VEHICLES', 'INTELLIGENCE', 'MISSILES']

export class FundsWindow extends GameWindow {
  constructor ({ gui }: WithGui) {
    super({ gui, name: 'colonyAnalysis' })
  }

  static parts (amount: number): [number, number, number] {
    const millions = Math.min(10, Math.trunc(amount / 1000000))
    let rest = amount - millions * 1000000
    const hundreds = Math.min(9, Math.trunc(rest / 100000))
    rest -= hundreds * 100000
    return [Math.min(19, Math.trunc(rest / 5000)), hundreds, millions]
  }

  /** A click on the bars of a fund's row: that part of it set. */
  press (x: number, y: number): void {
    const row = Math.floor((y - 72) / 10)
    if (row < 1 || row > 4) return
    const fund = FUNDS[row - 1]
    const parts = FundsWindow.parts(this.state.corporation.funds[fund])
    if (x >= 108 && x <= 187) parts[0] = Math.min(19, Math.max(0, Math.round((x - 108) / 4)))
    else if (x >= 188 && x <= 227) parts[1] = Math.min(9, Math.max(0, Math.round((x - 188) / 4)))
    else if (x >= 228 && x <= 271) parts[2] = Math.min(10, Math.max(0, Math.round((x - 228) / 4)))
    else return
    this.gui.effect(2)
    this.session.act({ type: 'fund', fund, amount: parts[0] * 5000 + parts[1] * 100000 + parts[2] * 1000000 })
  }

  content (s: IndexedSurface): void {
    const c = this.state.corporation
    this.gui.blocks.draw(s, 'colonyAnalysis', {
      money: c.money,
      'fund.construction': c.funds.CONSTRUCTION,
      'fund.vehicles': c.funds.VEHICLES,
      'fund.intelligence': c.funds.INTELLIGENCE,
      'fund.missiles': c.funds.MISSILES
    })
    const amounts = [c.money, ...FUNDS.map((f) => c.funds[f])]
    amounts.forEach((amount, row) => {
      const [fives, hundreds, millions] = FundsWindow.parts(amount)
      const y = 73 + row * 10
      this.gui.art.bar(s, 112, y, fives)
      this.gui.art.bar(s, 192, y, hundreds)
      this.gui.art.bar(s, 232, y, millions)
    })
  }
}
