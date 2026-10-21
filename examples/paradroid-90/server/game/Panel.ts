// A player's panel while its droid is on a deck: the deck fading in on its screen as the droid arrives (in the palette
// it is shown in), and the panel's alert light.

import { Thing } from './Thing.ts'
import { AlertLight } from './AlertLight.ts'
import type { AlertLightOptions } from './AlertLight.ts'
import type { Things } from './Things.ts'
import type { Fade, PaletteName } from './Fade.ts'
import type { Turns } from './types.ts'

export class Panel extends Thing {
  declare things: Things
  declare fade: Fade
  declare palette: () => PaletteName
  declare alert: AlertLightOptions
  declare light: AlertLight | null

  /**
   * @param options
   * @param options.things the deck's things
   * @param options.fade the player's screen's fade
   * @param options.palette `()` the palette the deck is shown in
   * @param options.alert the alert light's parts: { player, pulses, animations }
   */
  constructor ({ things, fade, palette, alert }: { things: Things, fade: Fade, palette: () => PaletteName, alert: AlertLightOptions }) {
    super()
    this.things = things
    this.fade = fade
    this.palette = palette
    this.alert = alert
    this.light = null
  }

  * life (): Turns {
    this.light = this.things.addAfter(this, new AlertLight(this.alert))
    this.fade.in(this.palette())
    let fading = true
    for (;;) {
      if (fading && this.fade.moving && this.fade.on()) fading = false
      yield
    }
  }

  /** Its player gone from the deck: the panel and its light gone with it. */
  leaveDeck (): void {
    if (this.light) this.things.remove(this.light)
    this.things.remove(this)
  }
}
