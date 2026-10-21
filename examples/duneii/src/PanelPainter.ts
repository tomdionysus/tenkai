// The sidebar's panel as the original draws it (positions from its play screen): a raised box from the name
// widget's corner, the name centred over the picture box (a black outline, a raised edge over the picture's border)
// and the health bar with DMG under it; for a unit, its order buttons, each a raised box in a black outline, red
// when it is every selected unit's current order; several units selected (the remake's box selection) show as
// one: their type's name (or how many there are, of mixed types), the group picture, their health together. For a
// structure of the player's, the button under its picture (Repair, Upgrade...), then its kind's own box: the
// palace's (PalacePanel), the starport's (StarportPanel), a windtrap's, refinery's, silo's or outpost's word
// (InfoPanel), or what it builds next (ProductionPanel). Another house's structure shows only its name, picture
// and health. While placing, the placing panel (PlacingPanel). What the panel offers is PanelButtons'.

import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { StructureInfo, StructureSnapshot, UnitInfo, UnitSnapshot } from '../common/types.ts'
import { Widgets } from './Widgets.ts'
import { PanelArt } from './PanelArt.ts'
import { PanelButtons } from './PanelButtons.ts'
import type { Battle } from './Battle.ts'
import type { GroupPicture } from './GroupPicture.ts'
import type { HouseColours } from './HouseColours.ts'
import type { InfoPanel } from './InfoPanel.ts'
import type { Interaction } from './Interaction.ts'
import type { PalacePanel } from './PalacePanel.ts'
import type { PlacingPanel } from './PlacingPanel.ts'
import type { ProductionPanel } from './ProductionPanel.ts'
import type { StarportPanel } from './StarportPanel.ts'

/** The options of a {@link PanelPainter}. */
export interface PanelPainterOptions {
  widgets: Widgets
  art: PanelArt
  buttons: PanelButtons
  interaction: Interaction
  battle: Battle
  colours: HouseColours
  group: GroupPicture
  sprites: IndexedSheet
  units: UnitInfo[]
  structures: StructureInfo[]
  strings: string[]
  placing: PlacingPanel
  info: InfoPanel
  palace: PalacePanel
  starport: StarportPanel
  production: ProductionPanel
}

export class PanelPainter {
  declare widgets: Widgets
  declare art: PanelArt
  declare buttons: PanelButtons
  declare interaction: Interaction
  declare battle: Battle
  declare colours: HouseColours
  declare group: GroupPicture
  declare sprites: IndexedSheet
  declare units: UnitInfo[]
  declare structures: StructureInfo[]
  declare strings: string[]
  declare placing: PlacingPanel
  declare info: InfoPanel
  declare palace: PalacePanel
  declare starport: StarportPanel
  declare production: ProductionPanel

  /**
   * @param options
   * @param options.widgets
   * @param options.art
   * @param options.buttons What the panel offers
   * @param options.interaction Placing, the held panel
   * @param options.battle
   * @param options.colours The houses' colour tables (a group's picture in the house's)
   * @param options.group Several units' picture
   * @param options.sprites The things' pictures
   * @param options.units The unit table
   * @param options.structures The structure table
   * @param options.strings DUNE.ENG
   * @param options.placing
   * @param options.info
   * @param options.palace
   * @param options.starport
   * @param options.production
   */
  constructor ({ widgets, art, buttons, interaction, battle, colours, group, sprites, units, structures, strings, placing, info, palace, starport, production }: PanelPainterOptions) {
    this.widgets = widgets
    this.art = art
    this.buttons = buttons
    this.interaction = interaction
    this.battle = battle
    this.colours = colours
    this.group = group
    this.sprites = sprites
    this.units = units
    this.structures = structures
    this.strings = strings
    this.placing = placing
    this.info = info
    this.palace = palace
    this.starport = starport
    this.production = production
  }

  static get PALACE () { return 2 }
  static get STARPORT () { return 11 }
  // A group's name when its units are of more than one type
  static get UNITS () { return 'units' }
  static get WIDTH () { return 64 }
  static get HEIGHT () { return 82 }

  draw (frame: IndexedSurface): void {
    const w = this.widgets
    const art = this.art
    const panel = w.rect(Widgets.NAME)
    const ox = panel.x
    const oy = panel.y
    frame.fill(ox, oy, PanelPainter.WIDTH, PanelPainter.HEIGHT, 0)
    if (!this.battle.state) return
    const i = this.interaction
    const yard = i.placing !== null ? this.battle.structure(i.placing) : null
    if (yard && yard.linked) return this.placing.draw(frame, yard.linked.type)
    if (i.held !== null) return this.placing.draw(frame, i.held)
    const unit = this.buttons.selectedUnit()
    const s = this.buttons.selected()
    const thing = unit || s
    if (!thing) return
    // A structure when no unit is selected (thing is one or the other)
    const info: UnitInfo | StructureInfo = unit ? this.units[unit.type] : this.structures[s!.type]
    const units = unit ? this.buttons.selectedUnits() : []
    const group = units.length > 1
    const mixed = group && !!unit && units.some((u) => u.type !== unit.type)
    art.box(frame, ox, oy, PanelPainter.WIDTH, PanelPainter.HEIGHT)
    art.text(frame, mixed ? units.length + ' ' + PanelPainter.UNITS : this.buttons.nameOf(info), ox + 32, oy + 1)
    const pr = w.rect(Widgets.PICTURE)
    // A structure's picture in a black outline under a raised edge; a unit's in a white frame (as the original)
    if (!unit) frame.outline(pr.x - 1, pr.y - 1, pr.width + 2, pr.height + 2, PanelArt.OUTLINE)
    if (group && unit) frame.blit(this.group.get(this.colours.of(unit.house)), { dx: pr.x, dy: pr.y })
    else this.sprites.draw(frame, info.spriteId, pr.x, pr.y)
    if (unit) frame.outline(pr.x, pr.y, pr.width, pr.height, PanelArt.LIGHT)
    else art.bevel(frame, pr.x, pr.y, pr.width, pr.height)
    // A group's health is all its units' together
    const hp = group ? units.reduce((t, u) => t + u.hp, 0) : thing.hp
    const most = group ? units.reduce((t, u) => t + this.units[u.type].hitpoints, 0) : info.hitpoints
    art.health(frame, ox + 36, oy + 9, hp / most)
    art.text(frame, 'DMG', ox + 48, oy + 23)
    if (unit) return this.drawOrders(frame, units, ox)
    this.drawStructure(frame, s!, ox)
  }

  /** Each order all the selected units share: a raised box in a black outline, its name in the widgets' spacing. */
  drawOrders (frame: IndexedSurface, units: UnitSnapshot[], ox: number): void {
    const orders = this.buttons.orderOptions()
    Widgets.ORDERS.forEach((n, k) => {
      const action = orders[k]
      if (action === undefined) return
      const r = this.widgets.rect(n)
      this.art.button(frame, r)
      this.art.text(frame, this.strings[action + 1] || '', ox + 32, r.y + 1, 1, units.every((u) => u.action === action) ? PanelArt.CURRENT : PanelArt.INK)
    })
  }

  /** The button under the picture, the structure's own word (info), and its kind's box. */
  drawStructure (frame: IndexedSurface, s: StructureSnapshot, ox: number): void {
    const repair = this.buttons.repairButton()
    if (repair !== null) {
      const r = this.widgets.rect(Widgets.REPAIR)
      this.art.button(frame, r)
      const pressed = repair === PanelButtons.REPAIRING || repair === PanelButtons.UPGRADING
      this.art.text(frame, this.strings[repair] || '', ox + 32, r.y + 1, 1, pressed ? PanelArt.CURRENT : PanelArt.INK)
    }
    const own = s.house === this.battle.house
    if (own) this.info.draw(frame, s)
    switch (own ? s.type : -1) {
      case PanelPainter.PALACE: return this.palace.draw(frame, s)
      case PanelPainter.STARPORT: return this.starport.draw(frame, s)
      default: return this.production.draw(frame, s)
    }
  }
}
