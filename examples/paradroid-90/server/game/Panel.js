// A player's panel while its droid is on a deck: the deck fading in on its screen as the droid arrives (in the palette
// it is shown in), and the panel's alert light.

import { Thing } from './Thing.js'
import { AlertLight } from './AlertLight.js'

export class Panel extends Thing {
  /**
   * @param {object} options
   * @param {Things} options.things the deck's things
   * @param {Fade} options.fade the player's screen's fade
   * @param {function} options.palette `()` the palette the deck is shown in
   * @param {object} options.alert the alert light's parts: { player, pulses, animations }
   */
  constructor ({ things, fade, palette, alert }) {
    super()
    this.things = things
    this.fade = fade
    this.palette = palette
    this.alert = alert
    this.light = null
  }

  * life () {
    this.light = this.things.addAfter(this, new AlertLight(this.alert))
    this.fade.in(this.palette())
    let fading = true
    for (;;) {
      if (fading && this.fade.moving && this.fade.on()) fading = false
      yield
    }
  }

  /** Its player gone from the deck: the panel and its light gone with it. */
  leaveDeck () {
    if (this.light) this.things.remove(this.light)
    this.things.remove(this)
  }
}
