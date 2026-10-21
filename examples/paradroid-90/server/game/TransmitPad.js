// The transmit pad: unseen; the droid on it in transfer mode, once the ship has no robots left, is sent off the ship
// (the ship cleared). It never packs up.

import { Fixture } from './Fixture.js'

export class TransmitPad extends Fixture {
  touched () {
    const droid = this.deck.droidFor(this)
    if (droid && this.deck.ship.robotsLeft === 0) droid.voyager.shipCleared = true
  }
}
