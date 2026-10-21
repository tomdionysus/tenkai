// The lift's ride: the deck's things set aside, the ship's decks listed a cycle each, then the stick up or down moves
// to the next stop the same lift makes and fire leaves there; the droid will arrive at that stop's place.

import { LiftStops } from '../../common/LiftStops.ts'
import type { Player } from '../../common/Player.ts'
import type { Flow } from './Flow.ts'
import type { Stick } from './Stick.ts'
import type { Ship } from './Ship.ts'
import type { Things } from './Things.ts'
import type { Turns } from './types.ts'

const DECKS = 16
const FULL = 0xff
const LIFT_SOUND = 0x3f // the lift setting off and arriving; a stop passed
const STEP_SOUND = 0x2d
const LIFT_CHANNEL = 3

export class LiftRide {
  declare flow: Flow
  declare stick: Stick
  declare ship: Ship
  declare player: Player
  declare things: Things

  /**
   * @param options
   * @param options.flow whose cycles it runs
   * @param options.stick
   * @param options.ship
   * @param options.player
   * @param options.things
   */
  constructor ({ flow, stick, ship, player, things }: { flow: Flow, stick: Stick, ship: Ship, player: Player, things: Things }) {
    this.flow = flow
    this.stick = stick
    this.ship = ship
    this.player = player
    this.things = things
  }

  /** The ride, in the flow; true when it ends on another deck. */
  * ride (): Turns<boolean> {
    const p = this.player
    const from = p.deck
    this.flow.voyage.screen('lift', { stars: true })
    this.things.setAside()
    this.flow.voyage.sounds.silence()
    this.flow.voyage.sounds.sound(LIFT_SOUND, LIFT_CHANNEL)
    this.ship.otherDeck = p.deck
    let at = p.lift
    const ship = this.ship
    const texts = this.flow.voyage.text.store
    this.flow.print(texts.shipText(1))
    this.flow.print(texts.shipText(2))
    this.flow.fade.show('deck', FULL)
    yield * this.flow.cycle()
    for (let d = 0; d < DECKS; d++) {
      this.flow.print(texts.deckText(d, 'name'))
      yield * this.flow.cycle()
    }
    for (;;) {
      this.flow.print('textFrom')
      this.flow.print(texts.deckText(ship.otherDeck as number, 'name'))
      this.flow.print('textTo')
      this.flow.print(texts.deckText(p.deck, 'name'))
      this.flow.print(texts.deckText(p.deckChange - 1, 'note'))
      yield * this.flow.cycle()
      let moved = false
      for (;;) {
        yield * this.flow.cycle()
        const next = this.step(at)
        if (next) { at = next; moved = true; break }
        if (this.stick.pressed) break
      }
      if (!moved) break
    }
    const stops = this.ship.stops
    p.arriveY = p.arriveY + (stops.row(at) << 3)
    p.arriveX = p.arriveX + (stops.column(at) << 3)
    this.flow.voyage.sounds.sound(LIFT_SOUND, LIFT_CHANNEL)
    this.things.back()
    return p.deck !== from
  }

  // The stick up or down: the lift's next stop that way, if the same lift goes there
  step (at: number): number {
    const y = this.stick.y
    if (y === 0) return 0
    const stops = this.ship.stops
    const next = y < 0 ? at - (stops.constructor as typeof LiftStops).SIZE : at + (stops.constructor as typeof LiftStops).SIZE
    if (stops.lift(next) !== this.player.liftDeck) return 0
    this.flow.voyage.sounds.sound(STEP_SOUND, LIFT_CHANNEL)
    this.ship.otherDeck = this.player.deck
    this.player.deck = stops.deck(next)
    return next
  }
}
