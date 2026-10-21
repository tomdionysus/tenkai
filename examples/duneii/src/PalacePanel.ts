// The palace's box (OpenDUNE's action panel for a palace): when its weapon is ready, the button with its picture
// and name (Launch, Fremen, Saboteur); while the Death Hand waits for its target, Pick Target with the seconds left.

import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { HouseInfo, StructureSnapshot } from '../common/types.ts'
import { Widgets } from './Widgets.ts'
import { PanelArt } from './PanelArt.ts'
import type { Battle } from './Battle.ts'

/** The options of a {@link PalacePanel}. */
export interface PalacePanelOptions {
  widgets: Widgets
  art: PanelArt
  battle: Battle
  sprites: IndexedSheet
  houses: Record<number, HouseInfo>
  strings: string[]
}

export class PalacePanel {
  declare widgets: Widgets
  declare art: PanelArt
  declare battle: Battle
  declare sprites: IndexedSheet
  declare houses: Record<number, HouseInfo>
  declare strings: string[]

  /**
   * @param options
   * @param options.widgets
   * @param options.art
   * @param options.battle The clock
   * @param options.sprites
   * @param options.houses The house table (each house's special weapon)
   * @param options.strings DUNE.ENG
   */
  constructor ({ widgets, art, battle, sprites, houses, strings }: PalacePanelOptions) {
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
  static get WEAPON_PICTURES (): number[] { return [0, 30, 94, 96] }
  static get TICKS_A_SECOND () { return 50 }
  static get LINE () { return 8 }

  draw (frame: IndexedSurface, s: StructureSnapshot): void {
    const w = this.widgets
    const art = this.art
    const ir = w.rect(Widgets.ITEM_PICTURE)
    if (s.missileUntil) {
      // The panel is drawn only with a state
      const clock = this.battle.state!.clock
      const left = Math.max(0, Math.ceil((s.missileUntil - ((clock && clock.timer) || 0)) / PalacePanel.TICKS_A_SECOND))
      art.lines(frame, (this.strings[PalacePanel.PICK_TARGET] || '').replace('%d', String(left)), ir.x + 2, ir.y + 2, PalacePanel.LINE)
      return
    }
    if (s.countDown) return
    const house: Partial<HouseInfo> = this.houses[s.house] || {}
    const weapon = house.specialWeapon || 0
    art.button(frame, ir)
    const picture = PalacePanel.WEAPON_PICTURES[weapon]
    if (picture) {
      this.sprites.draw(frame, picture, ir.x + 2, ir.y + 2)
      frame.outline(ir.x + 2, ir.y + 2, 32, 24, PanelArt.LIGHT)
    }
    art.label(frame, this.strings[PalacePanel.SPECIAL + weapon] || '', w.rect(Widgets.NAME), w.rect(Widgets.ITEM_STATUS))
  }
}
