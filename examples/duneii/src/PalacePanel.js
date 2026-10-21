// The palace's box (OpenDUNE's action panel for a palace): when its weapon is ready, the button with its picture
// and name (Launch, Fremen, Saboteur); while the Death Hand waits for its target, Pick Target with the seconds left.

import { Widgets } from './Widgets.js'
import { PanelArt } from './PanelArt.js'

export class PalacePanel {
  /**
   * @param {object} options
   * @param {Widgets} options.widgets
   * @param {PanelArt} options.art
   * @param {Battle} options.battle The clock
   * @param {IndexedSprites} options.sprites
   * @param {object[]} options.houses The house table (each house's special weapon)
   * @param {object} options.strings DUNE.ENG
   */
  constructor ({ widgets, art, battle, sprites, houses, strings }) {
    this.widgets = widgets
    this.art = art
    this.battle = battle
    this.sprites = sprites
    this.houses = houses
    this.strings = strings
  }

  // DUNE.ENG's Launch, Fremen and Saboteur (by the house's weapon, from 1), and Pick Target T-Minus: %d
  static get SPECIAL () { return 41 }
  static get PICK_TARGET () { return 85 }
  // The weapons' pictures on the button (the Death Hand, the Fremen, the saboteur; none for no weapon)
  static get WEAPON_PICTURES () { return [0, 30, 94, 96] }
  static get TICKS_A_SECOND () { return 50 }
  static get LINE () { return 8 }

  draw (frame, s) {
    const w = this.widgets
    const art = this.art
    const ir = w.rect(Widgets.ITEM_PICTURE)
    if (s.missileUntil) {
      const clock = this.battle.state.clock
      const left = Math.max(0, Math.ceil((s.missileUntil - ((clock && clock.timer) || 0)) / PalacePanel.TICKS_A_SECOND))
      const lines = (this.strings[PalacePanel.PICK_TARGET] || '').replace('%d', left).split('\r')
      lines.forEach((line, k) => art.left(frame, line, ir.x + 2, ir.y + 2 + k * PalacePanel.LINE))
      return
    }
    if (s.countDown) return
    const weapon = (this.houses[s.house] || {}).specialWeapon || 0
    art.button(frame, ir)
    const picture = PalacePanel.WEAPON_PICTURES[weapon]
    if (picture) {
      this.sprites.draw(frame, picture, ir.x + 2, ir.y + 2)
      art.outline(frame, ir.x + 2, ir.y + 2, 32, 24, PanelArt.LIGHT)
    }
    art.label(frame, this.strings[PalacePanel.SPECIAL + weapon] || '', w.rect(Widgets.NAME), w.rect(Widgets.ITEM_STATUS))
  }
}
