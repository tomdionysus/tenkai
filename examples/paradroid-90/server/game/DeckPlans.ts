// The console's ship data: the ship's plan, then (the stick moved left or right) its decks listed, each marked by
// whether robots are left on it and whether the droid is on it; fire leaves.

const DECKS = 16
const MOVE_SOUND = 0x32 // the stick moved from the plan to the list or back

import type { ScreenParts } from './Voyager.ts'
import type { Turns } from './types.ts'

export class DeckPlans {
  declare flow: ScreenParts['flow']
  declare stick: ScreenParts['stick']
  declare things: ScreenParts['things']
  declare typing: ScreenParts['typing']
  declare ship: ScreenParts['ship']
  declare player: ScreenParts['player']
  declare texts: ScreenParts['texts']

  /**
   * @param options
   * @param options.flow
   * @param options.stick
   * @param options.things
   * @param options.typing
   * @param options.ship
   * @param options.player
   * @param options.texts the texts: { store (the Texts) }
   */
  constructor ({ flow, stick, things, typing, ship, player, texts }: ScreenParts) {
    this.flow = flow
    this.stick = stick
    this.things = things
    this.typing = typing
    this.ship = ship
    this.player = player
    this.texts = texts
  }

  * show (): Turns {
    const flow = this.flow
    flow.voyage.screen('deckPlans', { stars: true })
    this.typing.type('deckPlans')
    for (;;) {
      flow.print(this.texts.store.shipText(1))
      yield * flow.cycle()
      if (yield * this.waitForStick(true)) break
      flow.voyage.sounds.sound(MOVE_SOUND, 0)
      flow.print(this.texts.store.shipText(2))
      const here = this.player.deck
      for (let d = 0; d < DECKS; d++) {
        const robots = this.ship.robots[d]
        const mark = d === here ? (robots ? 'textTo' : 'textToEmpty') : (robots ? 'textFrom' : 'textFromEmpty')
        flow.print(mark)
        flow.print(this.texts.store.deckText(d, 'name'))
        yield * flow.cycle()
      }
      if (yield * this.waitForStick(false)) break
      flow.voyage.sounds.sound(MOVE_SOUND, 0)
    }
    this.things.clear()
  }

  // Until the stick moves left or right (the first time, once the typing is done); true on fire
  * waitForStick (settled: boolean): Turns<boolean> {
    for (;;) {
      yield * this.flow.cycle()
      if (this.stick.pressed) return true
      if (settled && this.things.list.length) continue
      if (this.stick.x) return false
    }
  }
}
