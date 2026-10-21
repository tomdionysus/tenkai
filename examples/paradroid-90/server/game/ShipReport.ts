// The console's in-game statistics: ships entered, shots fired, robot hits and the accuracy, transfers, robots and
// raiders destroyed, written into its text; fire leaves.

const PERCENT = 100
const FULL = 0xff

import type { ScreenParts } from './Voyager.ts'
import type { Turns } from './types.ts'

export class ShipReport {
  declare flow: ScreenParts['flow']
  declare stick: ScreenParts['stick']
  declare things: ScreenParts['things']
  declare typing: ScreenParts['typing']
  declare player: ScreenParts['player']
  declare texts: ScreenParts['texts']

  /**
   * @param options
   * @param options.flow
   * @param options.stick
   * @param options.things
   * @param options.typing
   * @param options.player
   * @param options.texts the texts written into: { numbers }
   */
  constructor ({ flow, stick, things, typing, player, texts }: ScreenParts) {
    this.flow = flow
    this.stick = stick
    this.things = things
    this.typing = typing
    this.player = player
    this.texts = texts
  }

  * show (): Turns {
    const flow = this.flow
    flow.voyage.screen('shipReport')
    this.write()
    this.typing.type('shipReport')
    flow.cycleWork()
    flow.fade.show('deck', FULL)
    yield
    do yield * flow.cycle()
    while (!this.stick.pressed)
    this.things.clear()
  }

  write (): void {
    const p = this.player
    const n = (value: number, text: string): void => this.texts.numbers.write(value, 1, text)
    n(p.ship + 2 - p.shipsBefore, 'textShipsLeft')
    n(p.shotsFired, 'textShots')
    n(p.robotHits, 'textHits')
    let rate = 0
    if (p.shotsFired) {
      const product = p.robotHits * PERCENT
      const q = Math.floor(product / p.shotsFired)
      // When the quotient does not fit 16 bits the original's divide leaves the dividend, its low 16 bits then taken
      const quotient = q > 0xffff ? product & 0xffff : q
      rate = ((quotient << 16) >> 16) <= PERCENT ? quotient : 0
    }
    n(rate, 'textAccuracy')
    n(p.transfers, 'textTransfers')
    n(p.robotsDestroyed, 'textRobotsShot')
    n(p.raidersDestroyed, 'textRaidersShot')
  }
}
