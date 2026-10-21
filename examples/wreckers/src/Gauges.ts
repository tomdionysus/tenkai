// The HUD's gauges fed each frame from the player's view: the generator, air and gravity levels (outside, the
// suit's power, oxygen and spray fluid), the officer's health, and the self-destruct's 80-second lines.

import type { Hud } from './Hud.ts'
import type { PlayerView } from './PlayerView.ts'

export class Gauges {
  declare hud: Hud
  declare view: PlayerView

  /**
   * @param hud
   * @param view
   */
  constructor (hud: Hud, view: PlayerView) {
    this.hud = hud
    this.view = view
  }

  update (dt: number): void {
    Object.assign(this.hud, this.view.gauges())
    this.hud.update(dt)
  }
}
