// The box (widget 5) of a structure that builds: what it builds next, its picture in a white frame, its footprint
// on the grid for a yard, and its state as the original words it (Build it, %d%% done, On hold, Place it,
// Completed: PanelButtons.status); while the structure upgrades, no picture but Upgrading %d%% done in two lines
// set low in the box from the left (the original's STR_UPGRADINGD_DONE).

import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { StructureSnapshot } from '../common/types.ts'
import { Widgets } from './Widgets.ts'
import { PanelArt } from './PanelArt.ts'
import type { PanelButtons } from './PanelButtons.ts'

/** The options of a {@link ProductionPanel}. */
export interface ProductionPanelOptions {
  widgets: Widgets
  art: PanelArt
  buttons: PanelButtons
  sprites: IndexedSheet
  strings: string[]
}

export class ProductionPanel {
  declare widgets: Widgets
  declare art: PanelArt
  declare buttons: PanelButtons
  declare sprites: IndexedSheet
  declare strings: string[]

  /**
   * @param options
   * @param options.widgets
   * @param options.art
   * @param options.buttons The status, the item
   * @param options.sprites
   * @param options.strings DUNE.ENG
   */
  constructor ({ widgets, art, buttons, sprites, strings }: ProductionPanelOptions) {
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

  draw (frame: IndexedSurface, s: StructureSnapshot): void {
    if (!this.buttons.structureSelected() || s.objectType < 0) return
    const item = this.buttons.infoOf(s, s.linked ? s.linked.type : s.objectType)
    if (!item) return
    const w = this.widgets
    const art = this.art
    const ir = w.rect(Widgets.ITEM_PICTURE)
    art.button(frame, ir)
    if (s.upgrading) {
      art.lines(frame, (this.strings[ProductionPanel.UPGRADING_DONE] || '').replace('%d%%', (100 - s.upgradeTimeLeft) + '%'), ir.x + 2, ir.y + ir.height - 19, ProductionPanel.LINE)
      return
    }
    this.sprites.draw(frame, item.spriteId, ir.x + 2, ir.y + 2)
    frame.outline(ir.x + 2, ir.y + 2, 32, 24, PanelArt.LIGHT)
    // A yard builds structures, which have a size
    if (s.type === ProductionPanel.CONSTRUCTION_YARD && 'size' in item) art.footprint(frame, ir.x + 37, ir.y + 5, item.size[0], item.size[1])
    const status = this.buttons.status(s)
    const text = status === ProductionPanel.DONE ? this.strings[status].replace('%d%%', this.buttons.percent(s) + '%') : this.strings[status]
    art.label(frame, text, w.rect(Widgets.NAME), w.rect(Widgets.ITEM_STATUS))
  }
}
