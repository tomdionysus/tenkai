// The placing panel, as the original's (reference/place): the structure's name, its picture in a white frame, no
// health bar, Select location to build in three lines from the panel's left, and Cancel in its button (widget 7).

import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { StructureInfo } from '../common/types.ts'
import { Widgets } from './Widgets.ts'
import { PanelArt } from './PanelArt.ts'
import type { PanelButtons } from './PanelButtons.ts'

/** The options of a {@link PlacingPanel}. */
export interface PlacingPanelOptions {
  widgets: Widgets
  art: PanelArt
  buttons: PanelButtons
  sprites: IndexedSheet
  structures: StructureInfo[]
  strings: string[]
}

export class PlacingPanel {
  declare widgets: Widgets
  declare art: PanelArt
  declare buttons: PanelButtons
  declare sprites: IndexedSheet
  declare structures: StructureInfo[]
  declare strings: string[]

  /**
   * @param options
   * @param options.widgets
   * @param options.art
   * @param options.buttons The thing's name
   * @param options.sprites
   * @param options.structures The structure table
   * @param options.strings DUNE.ENG
   */
  constructor ({ widgets, art, buttons, sprites, structures, strings }: PlacingPanelOptions) {
    this.widgets = widgets
    this.art = art
    this.buttons = buttons
    this.sprites = sprites
    this.structures = structures
    this.strings = strings
  }

  static get SELECT_LOCATION () { return 84 }
  static get CANCEL () { return 30 }
  static get LINE () { return 8 }
  static get WIDTH () { return 64 }
  static get HEIGHT () { return 82 }

  /** The panel for the structure type being placed. */
  draw (frame: IndexedSurface, type: number): void {
    const w = this.widgets
    const art = this.art
    const panel = w.rect(Widgets.NAME)
    const ox = panel.x
    const oy = panel.y
    const info = this.structures[type]
    art.box(frame, ox, oy, PlacingPanel.WIDTH, PlacingPanel.HEIGHT)
    art.text(frame, this.buttons.nameOf(info), ox + 32, oy + 1)
    const pr = w.rect(Widgets.PICTURE)
    this.sprites.draw(frame, info.spriteId, pr.x, pr.y)
    frame.outline(pr.x, pr.y, pr.width, pr.height, PanelArt.LIGHT)
    art.lines(frame, this.strings[PlacingPanel.SELECT_LOCATION] || '', ox + 4, oy + 42, PlacingPanel.LINE)
    const c = w.rect(Widgets.CANCEL)
    art.button(frame, c)
    art.text(frame, this.strings[PlacingPanel.CANCEL] || 'Cancel', c.x + (c.width >> 1), c.y + 1, 1)
  }
}
