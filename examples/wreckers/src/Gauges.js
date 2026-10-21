// The HUD's gauges fed each frame from the player's view: the generator, air and gravity levels (outside, the
// suit's power, oxygen and spray fluid), the officer's health, and the self-destruct's 80-second lines.

export class Gauges {
  /**
   * @param {Hud} hud
   * @param {PlayerView} view
   */
  constructor (hud, view) {
    this.hud = hud
    this.view = view
  }

  update (dt) {
    Object.assign(this.hud, this.view.gauges())
    this.hud.update(dt)
  }
}
