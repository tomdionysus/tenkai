// The sidebar's panel as the original draws it (positions from its play screen): a raised box from the name
// widget's corner, the name centred over the picture box (a black outline, a raised edge over the picture's border)
// and the health bar with DMG under it; for a unit, its order buttons, each a raised box in a black outline, red
// when it is every selected unit's current order; several units selected (the remake's box selection) show as
// one: their type's name (or how many there are, of mixed types), the group picture, their health together. For a
// structure of the player's, the button under its picture (Repair, Upgrade...), then its kind's own box: the
// palace's (PalacePanel), the starport's (StarportPanel), a windtrap's, refinery's, silo's or outpost's word
// (InfoPanel), or what it builds next (ProductionPanel). Another house's structure shows only its name, picture
// and health. While placing, the placing panel (PlacingPanel). What the panel offers is PanelButtons'.

import { Widgets } from './Widgets.js'
import { PanelArt } from './PanelArt.js'
import { PanelButtons } from './PanelButtons.js'

export class PanelPainter {
  /**
   * @param {object} options
   * @param {Widgets} options.widgets
   * @param {PanelArt} options.art
   * @param {PanelButtons} options.buttons What the panel offers
   * @param {Interaction} options.interaction Placing, the held panel
   * @param {Battle} options.battle
   * @param {HouseColours} options.colours The houses' colour tables (a group's picture in the house's)
   * @param {GroupPicture} options.group Several units' picture
   * @param {IndexedSprites} options.sprites The things' pictures
   * @param {object[]} options.units The unit table
   * @param {object[]} options.structures The structure table
   * @param {object} options.strings DUNE.ENG
   * @param {PlacingPanel} options.placing
   * @param {InfoPanel} options.info
   * @param {PalacePanel} options.palace
   * @param {StarportPanel} options.starport
   * @param {ProductionPanel} options.production
   */
  constructor ({ widgets, art, buttons, interaction, battle, colours, group, sprites, units, structures, strings, placing, info, palace, starport, production }) {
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

  draw (frame) {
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
    const info = unit ? this.units[unit.type] : this.structures[s.type]
    const units = unit ? this.buttons.selectedUnits() : []
    const group = units.length > 1
    const mixed = group && units.some((u) => u.type !== unit.type)
    art.box(frame, ox, oy, PanelPainter.WIDTH, PanelPainter.HEIGHT)
    art.text(frame, mixed ? units.length + ' ' + PanelPainter.UNITS : this.buttons.nameOf(info), ox + 32, oy + 1)
    const pr = w.rect(Widgets.PICTURE)
    // A structure's picture in a black outline under a raised edge; a unit's in a white frame (as the original)
    if (!unit) art.outline(frame, pr.x - 1, pr.y - 1, pr.width + 2, pr.height + 2, PanelArt.OUTLINE)
    if (group) frame.blit(this.group.get(this.colours.of(unit.house)), { dx: pr.x, dy: pr.y })
    else this.sprites.draw(frame, info.spriteId, pr.x, pr.y)
    if (unit) art.outline(frame, pr.x, pr.y, pr.width, pr.height, PanelArt.LIGHT)
    else art.bevel(frame, pr.x, pr.y, pr.width, pr.height)
    // A group's health is all its units' together
    const hp = group ? units.reduce((t, u) => t + u.hp, 0) : thing.hp
    const most = group ? units.reduce((t, u) => t + this.units[u.type].hitpoints, 0) : info.hitpoints
    art.health(frame, ox + 36, oy + 9, hp / most)
    art.text(frame, 'DMG', ox + 48, oy + 23)
    if (unit) return this.drawOrders(frame, units, ox)
    this.drawStructure(frame, s, ox)
  }

  /** Each order all the selected units share: a raised box in a black outline, its name in the widgets' spacing. */
  drawOrders (frame, units, ox) {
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
  drawStructure (frame, s, ox) {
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
