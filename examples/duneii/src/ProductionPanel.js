// The box (widget 5) of a structure that builds: what it builds next, its picture in a white frame, its footprint
// on the grid for a yard, and its state as the original words it (Build it, %d%% done, On hold, Place it,
// Completed: PanelButtons.status); while the structure upgrades, no picture but Upgrading %d%% done in two lines
// set low in the box from the left (the original's STR_UPGRADINGD_DONE).

import { Widgets } from './Widgets.js'
import { PanelArt } from './PanelArt.js'

export class ProductionPanel {
  /**
   * @param {object} options
   * @param {Widgets} options.widgets
   * @param {PanelArt} options.art
   * @param {PanelButtons} options.buttons The status, the item
   * @param {IndexedSprites} options.sprites
   * @param {object} options.strings DUNE.ENG
   */
  constructor ({ widgets, art, buttons, sprites, strings }) {
    this.widgets = widgets
    this.art = art
    this.buttons = buttons
    this.sprites = sprites
    this.strings = strings
  }

  static get CONSTRUCTION_YARD () { return 8 }
  static get LINE () { return 8 }
  static get UPGRADING_DONE () { return 144 }
  static get DONE () { return 46 }

  draw (frame, s) {
    if (!this.buttons.structureSelected() || s.objectType < 0) return
    const item = this.buttons.infoOf(s, s.linked ? s.linked.type : s.objectType)
    if (!item) return
    const w = this.widgets
    const art = this.art
    const ir = w.rect(Widgets.ITEM_PICTURE)
    art.button(frame, ir)
    if (s.upgrading) {
      const lines = (this.strings[ProductionPanel.UPGRADING_DONE] || '').replace('%d%%', (100 - s.upgradeTimeLeft) + '%').split('\r')
      lines.forEach((line, k) => art.left(frame, line, ir.x + 2, ir.y + ir.height - 19 + k * ProductionPanel.LINE))
      return
    }
    this.sprites.draw(frame, item.spriteId, ir.x + 2, ir.y + 2)
    art.outline(frame, ir.x + 2, ir.y + 2, 32, 24, PanelArt.LIGHT)
    if (s.type === ProductionPanel.CONSTRUCTION_YARD) art.footprint(frame, ir.x + 37, ir.y + 5, item.size[0], item.size[1])
    const status = this.buttons.status(s)
    const text = status === ProductionPanel.DONE ? this.strings[status].replace('%d%%', this.buttons.percent(s) + '%') : this.strings[status]
    art.label(frame, text, w.rect(Widgets.NAME), w.rect(Widgets.ITEM_STATUS))
  }
}
